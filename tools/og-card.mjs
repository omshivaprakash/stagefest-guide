// Redraws the link preview card assets/og.jpg (1200x630) from live screenshots of the site, with the current number
// of festivals, and updates the count and the ?v= cache buster in index.html so social sites fetch the new card.
// Usage: node tools/og-card.mjs [--if-changed]   (needs the playwright package and its Chromium)
// --if-changed redraws only when the festival count differs from the one in index.html.
import { spawnSync } from 'node:child_process';
import { createServer } from 'node:http';
import { readFileSync, writeFileSync } from 'node:fs';
import { extname, join, normalize } from 'node:path';
import { chromium } from 'playwright';

const root = new URL('..', import.meta.url).pathname;
const check = spawnSync('node', ['check.mjs'], { cwd: root, encoding: 'utf8' });
const count = Number(/(\d+) festivals checked/.exec(check.stdout)?.[1]);
if (check.status || !count) throw new Error(`check.mjs failed:\n${check.stdout}${check.stderr}`);
const html = readFileSync(join(root, 'index.html'), 'utf8');
const shown = Number(/(\d+) theatre and dance festivals/.exec(html)[1]);
if (process.argv.includes('--if-changed') && shown === count) {
  console.log(`Link preview already says ${count} festivals`);
  process.exit(0);
}

const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.webmanifest': 'application/manifest+json' };
const server = createServer((request, reply) => {
  let path = normalize(decodeURIComponent(new URL(request.url, 'http://x').pathname)).replace(/^(\.\.[/\\])+/, '');
  if (path.endsWith('/')) path += 'index.html';
  try { reply.writeHead(200, { 'content-type': types[extname(path)] || 'application/octet-stream' }).end(readFileSync(join(root, path))); }
  catch { reply.writeHead(404).end(); }
}).listen(0);
const site = `http://localhost:${server.address().port}/`;

const browser = await chromium.launch();
const shot = async options => {
  const page = await browser.newPage({ serviceWorkers: 'block', ...options });
  await page.goto(site);
  await page.waitForSelector('#home-kpis .kpi');
  await page.waitForTimeout(300);
  await page.waitForLoadState('networkidle');
  const png = (await page.screenshot()).toString('base64');
  await page.close();
  return `data:image/png;base64,${png}`;
};
const desktop = await shot({ viewport: { width: 1000, height: 700 }, deviceScaleFactor: 1 });
const phone = await shot({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
const card = await browser.newPage({ viewport: { width: 1200, height: 630 } });
await card.setContent(`<base href="${site}"><link rel="stylesheet" href="fonts/fonts.css"><style>
  body { margin: 0; width: 1200px; height: 630px; overflow: hidden; background: #fff; font-family: Inter, sans-serif; position: relative; }
  .logo { position: absolute; left: 64px; top: 60px; width: 64px; height: 64px; }
  h1 { position: absolute; left: 64px; top: 150px; margin: 0; font: 600 62px/1.1 Fraunces, Georgia, serif; color: #1c1917; letter-spacing: -.5px; }
  p { position: absolute; left: 64px; top: 236px; width: 520px; margin: 0; font-size: 24px; line-height: 1.5; color: #57534e; }
  b, .foot { color: #86198f; font-weight: 700; }
  .foot { position: absolute; left: 64px; bottom: 46px; font-size: 22px; }
  .desk { position: absolute; left: 640px; top: 70px; width: 640px; height: 450px; object-fit: cover; object-position: left top; border-radius: 12px; box-shadow: 0 10px 40px rgba(0,0,0,.14); }
  .phone { position: absolute; left: 930px; top: 250px; width: 226px; border: 8px solid #1c1917; border-radius: 30px; overflow: hidden; height: 420px; background: #fff; }
  .phone img { width: 100%; display: block; }
</style><img class="logo" src="assets/logo.svg"><h1>StageFest Guide</h1>
<p><b>${count} theatre and dance festivals</b>, starting with India: where they happen, when they usually run, and which are on now.</p>
<div class="foot">Free · Works offline · Open source</div><img class="desk" src="${desktop}"><div class="phone"><img src="${phone}"></div>`);
await card.evaluate(() => document.fonts.ready);
writeFileSync(join(root, 'assets/og.jpg'), await card.screenshot({ type: 'jpeg', quality: 85 }));
await browser.close();
server.close();

const version = Number(/og\.jpg\?v=(\d+)/.exec(html)[1]) + 1;
writeFileSync(join(root, 'index.html'), html.replace(/og\.jpg\?v=\d+/g, `og.jpg?v=${version}`).replace(/\d+ theatre and dance festivals/g, `${count} theatre and dance festivals`));
console.log(`Link preview redrawn: ${shown} -> ${count} festivals, og.jpg?v=${version}`);
