// Validates the data files the site loads. Run by check.yml on every push and by extract.yml before a data commit.
import fs from 'fs';
import { execFileSync } from 'child_process';
const read = path => (fs.existsSync(path) ? JSON.parse(fs.readFileSync(path, 'utf8')) : null);
const fail = message => { console.error(message); process.exitCode = 1; };
const world = read('data/festivals/festivals.json');
const india = read('data/india/india.json');
const all = [...(world?.festivals || []), ...(india?.festivals || [])];
const ids = new Set();
for (const f of all) {
  if (!f.id || !f.name || !f.country) fail(`festival without id, name or country: ${JSON.stringify(f).slice(0, 120)}`);
  if (ids.has(f.id) && !f.wikidata) fail(`duplicate id ${f.id}`);
  ids.add(f.id);
  if (f.status && !['defunct', 'hiatus'].includes(f.status)) fail(`${f.id}: unknown status ${f.status}`);
  if (f.month && !/January|February|March|April|May|June|July|August|September|October|November|December/.test(f.month)) fail(`${f.id}: month without a month name: ${f.month}`);
  if (f.dates) fail(`${f.id}: exact dates are not kept here, only the usual month`);
}
for (const f of india?.festivals || []) if (!f.source) fail(`${f.id}: hand-listed festival without a source link`);
for (const file of ['app.js', 'calendar.js', 'geo.js', 'i18n.js', 'sw.js']) if (fs.existsSync(file)) execFileSync(process.execPath, ['--check', file]);
const sync = read('sync.json');
for (const s of sync?.sources || []) if (!s.id || !s.label) fail(`sync.json row without id or label`);
const merged = new Set((india?.festivals || []).map(f => f.wikidata).filter(Boolean));
console.log(`${all.length - (world?.festivals || []).filter(f => merged.has(f.id)).length} festivals checked (${world?.count ?? 0} from Wikidata, ${india?.festivals?.length ?? 0} hand-listed for India)`);
