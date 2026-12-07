// StageFest Guide: theatre, dance and opera festivals. Same layout and helpers as FilmFest Guide, festival-level only.
const byId = id => document.getElementById(id);
const search = byId('search');
const [country, state, city, monthSelect] = ['country', 'state', 'city', 'month'].map(byId);
const detail = byId('detail');
const content = byId('detail-content');
const results = byId('results');
const G = 'https://github.com/omshivaprakash/stagefest-guide';
const TABS = { overview: 'Overview', calendar: 'Calendar', festivals: 'Festivals', india: 'India', map: 'Map', past: 'No longer held', data: 'Data' };
const LISTS = ['festivals', 'india', 'past'];
const TYPES = ['Theatre', 'Dance', 'Opera', 'Puppetry', 'Street and circus', 'Fringe', 'Children and youth', 'Comedy and cabaret', 'Storytelling'];
let view = 'overview';
let type = '';

function element(tag, text, className) {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (className) node.className = className;
  return node;
}
function button(text, className, action) {
  const node = element('button', text, className);
  node.type = 'button';
  node.addEventListener('click', action);
  return node;
}
function source(url, label) {
  const link = element('a', label, 'source');
  link.href = url;
  link.target = '_blank';
  link.rel = 'noopener';
  return link;
}
function options(select, values, defaultLabel) {
  const previous = select.value;
  select.replaceChildren(new Option(defaultLabel, ''), ...values.map(value => new Option(value, value)));
  if (values.includes(previous)) select.value = previous;
}
function panel(heading, ...children) {
  const box = element('div', '', 'panel');
  box.append(element('h5', heading), ...children);
  return box;
}
const unique = values => [...new Set(values)];
const normalize = value => String(value || '').normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
const number = value => value.toLocaleString('en-IN');
const initials = name => name.replace(/^(the|le|la|il|el|festival)\s+/i, '').split(/\s+/).slice(0, 2).map(part => part[0]).join('').toUpperCase();
const isHeld = record => !['defunct', 'hiatus'].includes(record.status);
const cityOf = record => (record.city !== record.state ? record.city || '' : '');
const placeOf = record => unique([cityOf(record), record.state, record.country].filter(Boolean)).join(', ');
const statusText = record => ({ defunct: `No longer held${record.ended ? ` (ended ${record.ended})` : ''}`, hiatus: `On hiatus${record.ended ? ` since ${record.ended}` : ''}` })[record.status];
const optional = url => fetch(url).then(reply => (reply.ok ? reply.json() : null)).catch(() => null);

async function start() {
  const [world, india, sync] = await Promise.all([optional('data/festivals/festivals.json'), optional('data/india/india.json'), optional('sync.json')]);
  // Hand-listed Indian festivals replace the Wikidata record of the same festival (by Q-id or name) and keep its Q-id.
  const hand = (india?.festivals || []).map(record => ({ ...record, hand: true }));
  const handKey = new Map(hand.flatMap(record => [[normalize(record.name), record], [record.wikidata, record]]));
  const festivals = [...hand];
  for (const record of world?.festivals || []) {
    const same = handKey.get(record.id) || handKey.get(normalize(record.name));
    if (same) Object.assign(same, { wikidata: record.id, ll: same.ll || record.ll, wiki: same.wiki || record.wiki, since: same.since || record.since });
    else festivals.push(record);
  }
  for (const record of festivals) record.when = isHeld(record) ? festivalWhen(record) : null;
  const typed = () => festivals.filter(record => !type || record.types?.includes(type));

  // Type strip, like the festival strip on FilmFest: All plus each type with its count.
  const counts = new Map(TYPES.map(name => [name, festivals.filter(record => record.types?.includes(name)).length]));
  const chips = ['', ...TYPES.filter(name => counts.get(name))].map(name => {
    const chip = button(name || 'All', 'fchip', () => { type = name; go(view); });
    chip.dataset.type = name;
    return chip;
  });
  byId('type-strip').append(...chips);

  function kpis(target, values) {
    target.replaceChildren(...values.map(([value, caption]) => {
      const tile = element('div', '', 'kpi');
      tile.append(element('b', number(value)), element('span', caption));
      return tile;
    }));
  }
  const whenBadge = when => element('span', when.text, `when ${when.status}`);
  function whenChip(record) {
    const chip = button('', `wchip ${record.when.status}`, () => show(record));
    chip.append(element('b', record.short || record.name), element('span', record.when.brief));
    chip.title = `${record.name} · ${record.when.text}`;
    return chip;
  }
  const byLinks = (a, b) => Boolean(b.hand) - Boolean(a.hand) || (b.links || 0) - (a.links || 0);
  const onNow = records => records.filter(record => ['now', 'month'].includes(record.when?.status)).sort(byLinks);
  // Only usual months are known, so a festival whose month has passed this year is "next" again from next year's month.
  const comingNext = records => { const today = new Date(); return records.filter(record => record.when && record.when.status !== 'month' && record.when.start > today).sort((a, b) => a.when.start - b.when.start || byLinks(a, b)); };

  function renderOverview() {
    const records = typed();
    const held = records.filter(isHeld);
    kpis(byId('home-kpis'), [
      [held.length, `${type ? type.toLowerCase() : 'theatre, dance and opera'} festivals held today`],
      [unique(held.map(record => record.country)).length, 'countries with a festival'],
      [held.filter(record => record.country === 'India').length, 'in India'],
      [onNow(held).length, 'usually on about now'],
      [held.filter(record => record.when).length, 'with a usual month on record'],
      [records.length - held.length, 'no longer held']
    ]);
    const strip = (target, heading, list, empty) => {
      const chipsBox = element('div', '', 'wchips');
      chipsBox.append(...list.slice(0, 10).map(whenChip));
      byId(target).replaceChildren(element('h5', heading), list.length ? chipsBox : element('p', empty, 'meta'));
    };
    strip('ov-now', 'Happening now', onNow(held), 'Nothing on record for this month.');
    strip('ov-india', 'Coming next in India', comingNext(held.filter(record => record.country === 'India')), 'Nothing on record yet.');
  }

  function renderCalendar() {
    const today = new Date();
    const records = typed().filter(record => record.when);
    byId('cal-sub').textContent = `As of ${today.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}. Only the usual month is known, from Wikidata, past editions or the festival’s own pages, so “usually” never means confirmed dates. Check the festival’s site before you travel.`;
    const recent = records.filter(record => record.when.status === 'over' && record.when.end && today - record.when.end < 45 * 864e5).sort((a, b) => b.when.end - a.when.end);
    byId('cal-summary').replaceChildren(...[['Happening now', onNow(records), 'Nothing on record for this month.'], ['Coming next', comingNext(records), 'Nothing on record yet.'], ['Just finished', recent, 'Nothing in the last six weeks.']].map(([heading, list, empty]) => {
      const chipsBox = element('div', '', 'wchips');
      chipsBox.append(...list.slice(0, 8).map(whenChip));
      return panel(heading, list.length ? chipsBox : element('p', empty, 'meta'));
    }));
    // Twelve months from this one; each festival sits in the month its next (or current) run usually starts.
    const first = new Date(today.getFullYear(), today.getMonth(), 1);
    const months = Array.from({ length: 12 }, (_, index) => new Date(first.getFullYear(), first.getMonth() + index, 1));
    const key = date => date.getFullYear() * 12 + date.getMonth();
    const byMonth = new Map(months.map(date => [key(date), []]));
    for (const record of records) byMonth.get(key(record.when.start))?.push(record);
    byId('cal-months').replaceChildren(...months.map(date => {
      const list = byMonth.get(key(date)).sort(byLinks);
      const box = panel(`${MONTHS[date.getMonth()]} ${date.getFullYear()} · ${number(list.length)}`);
      if (key(date) === key(today)) box.classList.add('current');
      box.append(...list.slice(0, 12).map(record => {
        const row = button('', 'crow', () => show(record));
        row.append(element('b', record.short || record.name), element('span', record.when.status === 'month' ? 'likely on now' : 'dates TBC', `when ${record.when.status}`));
        row.title = `${record.name} · ${record.when.text}`;
        return row;
      }));
      if (!list.length) box.append(element('p', 'No festivals on record.', 'meta'));
      if (list.length > 12) box.append(button(`and ${number(list.length - 12)} more`, 'hlink', () => { reset(); monthSelect.value = MONTHS[date.getMonth()]; go('festivals'); }));
      return box;
    }));
  }

  // Lists: Festivals (held), India (held, in India), No longer held. Country → state → city narrow each other.
  const inView = record => (view === 'past' ? !isHeld(record) : isHeld(record) && (view !== 'india' || record.country === 'India'));
  function renderList() {
    byId('list-title').textContent = TABS[view];
    const base = typed().filter(inView);
    country.closest('label').hidden = view === 'india';
    if (view === 'india') country.value = '';
    options(country, unique(base.map(record => record.country)).sort(), 'All countries');
    const inCountry = base.filter(record => !country.value || record.country === country.value);
    options(state, unique(inCountry.map(record => record.state).filter(Boolean)).sort(), 'All states');
    const inState = inCountry.filter(record => !state.value || record.state === state.value);
    options(city, unique(inState.map(cityOf).filter(Boolean)).sort(), 'All cities');
    options(monthSelect, MONTHS, 'Any month');
    const words = normalize(search.value).split(/\s+/).filter(Boolean);
    const items = inState.filter(record => (!city.value || cityOf(record) === city.value)
      && (!monthSelect.value || (record.month || '').includes(monthSelect.value) || (record.when && record.when.start.getMonth() === MONTHS.indexOf(monthSelect.value)))
      && words.every(word => normalize([record.name, record.short, placeOf(record), record.desc, ...(record.types || [])].join(' ')).includes(word)))
      .sort((a, b) => byLinks(a, b) || a.name.localeCompare(b.name));
    byId('count').textContent = `${number(items.length)} ${items.length === 1 ? 'festival' : 'festivals'}${view === 'past' ? ' no longer held' : ''}`;
    const shown = items.slice(0, 240);
    results.replaceChildren(...shown.map(record => {
      const card = button('', 'result', () => show(record));
      const copy = element('span', '', 'result-copy');
      const line = [placeOf(record), view === 'past' ? [record.since, record.ended].filter(Boolean).join('–') : record.month && `usually ${record.month}`].filter(Boolean).join(' · ');
      copy.append(element('span', (record.types || []).join(' · ') || 'Festival', 'tag'), element('span', record.name, 'card-title'), element('span', line, 'card-copy'));
      const thumb = element('span', initials(record.short || record.name), 'thumbnail');
      thumb.setAttribute('aria-hidden', 'true');
      card.append(thumb, copy);
      return card;
    }));
    if (items.length > shown.length) results.append(element('p', `Showing the first ${shown.length}. Narrow by place, month or search to see the rest.`, 'meta'));
    if (!items.length) results.append(element('p', 'No festivals match. Try clearing a filter.', 'empty'));
  }
  function reset() {
    for (const input of [search, country, state, city, monthSelect]) input.value = '';
  }
  for (const input of [country, state, city, monthSelect]) input.addEventListener('change', renderList);
  search.addEventListener('input', renderList);
  byId('reset').addEventListener('click', () => { reset(); renderList(); });

  // Map, the same schematic projection as FilmFest Guide, plus a count per country.
  function svgNode(tag, attrs) {
    const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
    for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
    return node;
  }
  function renderMap() {
    const records = typed().filter(record => isHeld(record));
    const placed = records.filter(record => record.ll);
    const [W, H, x0, x1, y0, y1] = [720, 330, -180, 180, -56, 80];
    const px = lon => ((lon - x0) / (x1 - x0)) * W;
    const py = lat => ((y1 - lat) / (y1 - y0)) * H;
    const svg = svgNode('svg', { class: 'map', viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': 'World map of festivals' });
    for (const outline of Object.values(LAND)) svg.append(svgNode('polygon', { class: 'land', points: outline.map(([lon, lat]) => `${px(lon).toFixed(1)},${py(lat).toFixed(1)}`).join(' ') }));
    for (const record of placed) {
      const dot = svgNode('circle', { cx: px(record.ll[0]).toFixed(1), cy: py(record.ll[1]).toFixed(1), r: record.hand ? 4 : 2.2, tabindex: 0 });
      const title = svgNode('title', {});
      title.textContent = `${record.name} · ${placeOf(record)}`;
      dot.append(title);
      dot.addEventListener('click', () => show(record));
      dot.addEventListener('keydown', event => { if (event.key === 'Enter') show(record); });
      svg.append(dot);
    }
    byId('map-svg').replaceChildren(svg);
    byId('map-sub').textContent = `${number(placed.length)} festivals with a place on record. A dot marks the city, or the country’s centre when only the country is known.`;
    const tally = new Map();
    for (const record of records) tally.set(record.country, (tally.get(record.country) || 0) + 1);
    const rows = [...tally].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 40);
    const peak = Math.max(1, ...rows.map(([, n]) => n));
    byId('map-bars').replaceChildren(element('h5', 'Festivals by country'), ...rows.map(([name, n]) => {
      const row = button('', 'vb', () => { reset(); go(name === 'India' ? 'india' : 'festivals'); if (name !== 'India') { country.value = name; renderList(); } });
      const fill = element('i');
      fill.style.width = `${Math.max(1, (n / peak) * 100)}%`;
      row.append(element('span', name), fill, element('em', number(n)));
      return row;
    }));
  }

  async function renderData() {
    const stamps = await Promise.all((sync?.sources || []).map(row => (row.updated ? row : optional(`data/${row.id}/sync.json`).then(stamp => ({ ...row, ...stamp })))));
    byId('sync-list').replaceChildren(...stamps.map(row => {
      const item = element('li');
      item.append(element('b', row.label), ` · ${row.schedule}${row.updated ? ` · last changed ${row.updated.slice(0, 10)}` : ' · not run yet'}${row.records ? ` · ${number(row.records)} records` : ''}`);
      return item;
    }));
  }

  // Detail sheet
  let aboutTexts;
  function open(title, kicker) {
    const kick = element('p', kicker, 'kicker');
    const heading = element('h2', title);
    heading.id = 'detail-title';
    content.replaceChildren(kick, heading);
    if (!detail.open) detail.showModal();
  }
  function list(title, items) {
    if (!items.length) return;
    const ul = element('ul');
    ul.append(...items.map(item => {
      const li = element('li');
      li.append(item);
      return li;
    }));
    content.append(element('h3', title), ul);
  }
  function show(record) {
    open(record.name, [record.country === 'India' ? 'India' : record.region, record.hand ? 'Listed by hand' : 'From Wikidata'].filter(Boolean).join(' · '));
    if (record.types) content.append(element('p', record.types.join(' · '), 'tag'));
    if (statusText(record)) content.append(element('p', statusText(record), `tag ${record.status}`));
    content.append(element('p', [placeOf(record) + (record.approx ? ' (map position approximate)' : ''), record.since && `since ${record.since}`, record.month && `usually in ${record.month}`].filter(Boolean).join(' · '), 'meta'));
    if (record.when) content.append(whenBadge(record.when));
    const about = element('p', record.note || (record.desc ? record.desc[0].toUpperCase() + record.desc.slice(1) + '.' : ''));
    content.append(about);
    const key = record.wikidata || record.id;
    (aboutTexts ||= optional('data/festivals/about.json')).then(texts => { if (texts?.[key] && !record.note) about.textContent = texts[key]; });
    list('Sources', [
      record.url && source(record.url, isHeld(record) ? 'Official festival website' : 'Former festival website (may be offline)'),
      record.source && source(record.source, record.source.includes('wikipedia.org') ? 'Wikipedia' : `Source: ${new URL(record.source).hostname.replace(/^www\./, '')}`),
      record.wiki && record.wiki !== record.source && source(record.wiki, 'Wikipedia'),
      /^Q\d+$/.test(key) && source(`https://www.wikidata.org/wiki/${key}`, 'Wikidata')
    ].filter(Boolean));
    content.append(element('p', 'Dates change from year to year. Only the usual month is kept here, so check the festival’s own site for this year’s dates.', 'meta'));
  }
  function showAbout() {
    open('About StageFest Guide', 'A sister of FilmFest Guide and LitFest Guide');
    const about = element('div', '', 'about');
    const section = (title, ...parts) => {
      if (title) about.append(element('h3', title));
      const p = element('p');
      p.append(...parts.map(part => (Array.isArray(part) ? source(...part) : part)));
      about.append(p);
    };
    section('What this is', 'A free guide to theatre, dance, opera, puppetry and street-arts festivals around the world, starting with India: where they happen, when they usually run, and which are on about now.');
    section('Where the data comes from', 'The world list is built weekly from ', ['https://www.wikidata.org/', 'Wikidata'], ' (CC0), with opening lines from English Wikipedia (CC BY-SA 4.0). Wikidata has few Indian festivals, so those are listed by hand, each with a link to where its usual month comes from.');
    section('Dates', 'Only the usual month is kept, never exact dates, because they move each year. “Likely on now” and “dates TBC” say just that. Check the festival’s own site before you travel.');
    section('Festival types', 'Types come from the Wikidata class each festival is filed under plus words in its name and description, so treat them as a guide. A festival can have several.');
    section('Language (beta)', 'Menus, headings and buttons can be shown in Kannada or Hindi. Festival names and descriptions stay as published. Corrections from native speakers are welcome on GitHub.');
    about.append(document.querySelector('#overview .lsw').cloneNode(true));
    section('Your privacy', 'No account, no tracking, no analytics and no cookies. Links to festival sites open only when you tap them.');
    section('Use it as an app', 'Add it to your home screen from your browser’s menu. It works offline once you have visited.');
    section('Corrections and contact', 'Spotted a mistake, or know a festival that is missing? ', [`${G}/issues/new`, 'Open an issue on GitHub'], '. Also see ', ['https://omshivaprakash.github.io/filmfest-guide/', 'FilmFest Guide'], ' and ', ['https://omshivaprakash.github.io/litfest-speaker-guide/', 'LitFest Guide'], '.');
    section('Idea and credit', 'The idea for this guide, its direction and what goes into it come from ', ['https://omshivaprakash.github.io/', 'omshivaprakash'], '. Having the idea counts as much as building the site or gathering the data: each is an equal contribution, and each is credited. The facts themselves come from the people who record festivals on Wikidata and Wikipedia, from the festivals’ own published programmes, and from everyone who sends a correction.');
    section('', 'Code and data: ', [G, 'github.com/omshivaprakash/stagefest-guide'], ' · Built by ', ['https://omshivaprakash.github.io/', 'omshivaprakash'], '.');
    content.append(about);
  }
  byId('open-about').addEventListener('click', showAbout);
  byId('open-search').addEventListener('click', () => { go('festivals'); search.focus(); });
  for (const link of document.querySelectorAll('[data-go]')) link.addEventListener('click', () => go(link.dataset.go));

  function go(next) {
    view = next;
    const url = new URL(location.href);
    if (type) url.searchParams.set('type', type);
    else url.searchParams.delete('type');
    url.hash = view === 'overview' ? '' : view;
    if (url.href !== location.href) history.pushState(null, '', url);
    render();
  }
  function readLocation() {
    const tab = location.hash.slice(1);
    view = Object.hasOwn(TABS, tab) ? tab : 'overview';
    const wanted = new URLSearchParams(location.search).get('type') || '';
    type = TYPES.includes(wanted) ? wanted : '';
  }
  function render() {
    byId('loading')?.remove();
    for (const chip of chips) chip.setAttribute('aria-pressed', String(chip.dataset.type === type));
    byId('tabs').replaceChildren(...Object.entries(TABS).map(([key, text]) => {
      const link = element('a', text);
      link.href = `${type ? `?type=${encodeURIComponent(type)}` : './'}${key === 'overview' ? '' : `#${key}`}`;
      if (key === view) link.setAttribute('aria-current', 'page');
      link.addEventListener('click', event => { event.preventDefault(); go(key); });
      return link;
    }));
    byId('tabs').querySelector('[aria-current]')?.scrollIntoView({ block: 'nearest', inline: 'center' });
    document.body.dataset.view = view;
    for (const id of ['overview', 'calendar', 'map', 'data']) byId(id).hidden = view !== id;
    byId('list').hidden = !LISTS.includes(view);
    ({ overview: renderOverview, calendar: renderCalendar, map: renderMap, data: renderData })[view]?.();
    if (LISTS.includes(view)) renderList();
    document.title = view === 'overview' ? 'StageFest Guide' : `${TABS[view]} · StageFest Guide`;
  }
  addEventListener('popstate', () => { readLocation(); render(); });
  readLocation();
  render();
}

start().catch(error => {
  byId('loading').textContent = 'The festival list could not be loaded. Check your connection and reload.';
  console.error(error);
});
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js');
