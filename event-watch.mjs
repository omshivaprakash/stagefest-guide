// node event-watch.mjs [--today YYYY-MM-DD]
// Lists festivals whose confirmed dates put them a week ahead (7 or 6 days before the first day), just before (2, 1 or 0 days)
// or on right now, as a Markdown checklist for a person to compare with each festival's own site (programme, guests, date changes).
// Nothing is changed in the data and no date is invented. Festivals with exact edition dates are listed as they are; festivals on the guide's
// hand-checked lists (files under data/ named hand, india or announced) that have only a usual month are listed too, marked "dates not confirmed".
// Prints nothing when no festival is close.
// The event-watch workflow posts the output as one standing issue and closes it when nothing is close. Plain Node, no packages, no AI.
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';

const { festivalWhen } = createRequire(import.meta.url)('./calendar.js');
const arg = process.argv.indexOf('--today');
const today = arg > 0 ? new Date(`${process.argv[arg + 1]}T00:00:00`) : new Date(new Date().getFullYear(), new Date().getMonth(), new Date().getDate());
const day = 864e5;

// Gather festival records from every JSON file under data/ (and catalog.json): arrays named "festivals" whose items have an id,
// merged by id; plus announced editions ({ editions: { id: [..] } }) merged the way app.js does.
const files = [];
const walk = dir => { for (const name of readdirSync(dir)) { const path = join(dir, name); if (statSync(path).isDirectory()) walk(path); else if (name.endsWith('.json') && !/^(about|sync|shards|photos)\.json$/.test(name)) files.push(path); } };
if (existsSync('data')) walk('data');
if (existsSync('catalog.json')) files.push('catalog.json');
const records = new Map(), announced = [], curated = new Set();
for (const path of files) {
  let data; try { data = JSON.parse(readFileSync(path, 'utf8')); } catch { continue; }
  let list = Array.isArray(data?.festivals) ? data.festivals : (Array.isArray(data?.worldFestivals) ? data.worldFestivals : []);
  if (data?.festivals && !Array.isArray(data.festivals) && typeof data.festivals === 'object') list = Object.entries(data.festivals).map(([id, fields]) => ({ id, ...fields }));  // { id: fields } lists
  const isCurated = /(^|\/)(hand|india|announced)(\/|\.json$)/.test(path);
  for (const record of list) {
    if (!record || typeof record.id !== 'string') continue;
    if (isCurated) curated.add(record.id);
    const known = records.get(record.id);
    if (!known) records.set(record.id, { ...record, editions: Array.isArray(record.editions) ? [...record.editions] : [] });
    else { for (const edition of Array.isArray(record.editions) ? record.editions : []) if (!known.editions.some(old => old.year === edition.year)) known.editions.push(edition); for (const key of ['url', 'website', 'short', 'name', 'month']) known[key] ||= record[key]; if (isCurated && record.month) known.month = record.month; }
  }
  if (data?.editions && !Array.isArray(data.editions) && typeof data.editions === 'object') announced.push(data.editions);
}
for (const map of announced) for (const [id, list] of Object.entries(map)) {
  const record = records.get(id); if (!record || !Array.isArray(list)) continue;
  for (const edition of list) { const same = record.editions.find(old => old.year === edition.year); if (same) Object.assign(same, { ...edition, ...same }); else record.editions.push({ ...edition }); }
}

const rows = [];
for (const record of records.values()) {
  const when = festivalWhen(record, today);
  if (!when?.start || (!when.sure && !curated.has(record.id))) continue;
  const toStart = Math.round((when.start - today) / day);
  let window;
  if (when.status === 'now' || (when.status === 'month' && !when.sure)) window = 'on now';
  else if (when.status === 'next' && (toStart === 7 || toStart === 6)) window = 'a week ahead';
  else if (when.status === 'next' && toStart >= 0 && toStart <= 2) window = 'just before';
  else continue;
  const url = record.url || record.website || record.official || '';
  rows.push({ window, toStart, line: `- [ ] **${record.short || record.name || record.id}** (\`${record.id}\`), ${window}: ${when.sure ? when.text.replace(/^(Next: |On now · )/, '') : `${when.brief}, dates not confirmed`}${url ? `. Site: ${url}` : ''}` });
}
const order = { 'on now': 0, 'just before': 1, 'a week ahead': 2 };
rows.sort((a, b) => order[a.window] - order[b.window] || a.toStart - b.toStart);
if (rows.length) console.log([`Event watch ${today.toISOString().slice(0, 10)}. Compare each with the festival's own site and add any announced date, programme or result to \`data/announced\` (or the hand list) with a source link; leave it out if no source says it.`, ...rows.map(row => row.line)].join('\n'));
