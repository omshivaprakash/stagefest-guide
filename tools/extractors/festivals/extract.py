"""Build data/festivals/ (festivals.json, about.json) from Wikidata and English Wikipedia.

    python3 tools/extractors/festivals/extract.py [cache-dir]          # fetch then build (what the weekly workflow runs)
    python3 tools/extractors/festivals/extract.py fetch <cache-dir>    # query the sources (slow, polite)
    python3 tools/extractors/festivals/extract.py build <cache-dir>    # write data/festivals/

Festivals are Wikidata items that are an instance of a theatre, dance, opera, puppetry, circus, street-theatre,
fringe or mime festival class (or a subclass), excluding film festivals and single editions. The classes are found by
their English label, so no Q-ids need keeping here. Only festivals with a name and a country are kept.
Wikidata is CC0. Descriptions quoted from Wikipedia are CC BY-SA and link to their article.
Adapted from FilmFest Guide's world-festivals extractor.
"""
import collections, json, os, re, sys, time, urllib.parse, urllib.request

SHARD = 'data/festivals'
UA = {'User-Agent': 'stagefest-guide-data/1.0 (open data project; github.com/omshivaprakash/stagefest-guide)'}
# English label of a Wikidata class -> the guide's festival type.
ROOTS = {'theatre festival': 'Theatre', 'theater festival': 'Theatre', 'drama festival': 'Theatre', 'Shakespeare festival': 'Theatre',
         'mime festival': 'Theatre', 'dance festival': 'Dance', 'ballet festival': 'Dance', 'opera festival': 'Opera',
         'puppetry festival': 'Puppetry', 'puppet festival': 'Puppetry', 'puppet theatre festival': 'Puppetry',
         'street theatre festival': 'Street and circus', 'circus festival': 'Street and circus', 'fringe festival': 'Fringe'}
MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
MIDDLE_EAST = {'Iran', 'Iraq', 'Israel', 'Jordan', 'Kuwait', 'Lebanon', 'Oman', 'Qatar', 'Saudi Arabia', 'Syria', 'United Arab Emirates', 'Yemen', 'Bahrain', 'State of Palestine', 'Palestine'}
NORTH = {'United States', 'Canada', 'Greenland'}
EXTRA_REGION = {'Hong Kong': 'Asia', 'Taiwan': 'Asia', 'Macau': 'Asia', 'Kosovo': 'Europe', 'Kingdom of the Netherlands': 'Europe', 'Puerto Rico': 'Latin America', 'Soviet Union': 'Europe', 'Yugoslavia': 'Europe', 'Czechoslovakia': 'Europe', 'West Germany': 'Europe', 'East Germany': 'Europe'}
FORMER = {'Czechoslovakia', 'Soviet Union', 'Yugoslavia', 'West Germany', 'East Germany', 'Socialist Federal Republic of Yugoslavia', 'Kingdom of Italy', 'Russian Empire', 'Serbia and Montenegro'}
STATE_NAMES = {'National Capital Territory of Delhi': 'Delhi'}
# Types from words in the name, description and Wikidata classes, on top of the class the festival was found by.
TYPES = [
    ('Theatre', r'theat|drama|play|stage|shakespeare|natak|rang|teatr|teatro|th[ée][aâ]tre|mime'),
    ('Dance', r'danc|ballet|danza|danse|tanz|nritya|natya|bharatanatyam|kathak|odissi|kuchipudi|mohiniyattam|manipuri|sattriya|flamenco|tango'),
    ('Opera', r'opera|oper\b|op[ée]ra'),
    ('Puppetry', r'puppet|marionet|guignol|shadow play|t[ií]tere'),
    ('Street and circus', r'street|circus|cirque|outdoor|acrobat|clown'),
    ('Fringe', r'fringe|off\b|alternative|avant'),
    ('Children and youth', r'child|kid|youth|young|jeune|junior|teen|family|school|student'),
    ('Comedy and cabaret', r'comedy|comed|cabaret|stand-?up|humou?r|burlesque'),
    ('Storytelling', r'storytell|spoken word|poetry'),
]


def get(url, data=None, tries=6):
    for attempt in range(tries):
        try:
            return urllib.request.urlopen(urllib.request.Request(url, data=data, headers={**UA, 'Accept': 'application/json, application/sparql-results+json'}), timeout=120).read()
        except Exception as error:  # 429 and timeouts: back off and retry
            print('retry', url[:80], error, file=sys.stderr)
            time.sleep(5 * (attempt + 1))
    return None


def sparql(query):
    body = get('https://query.wikidata.org/sparql', urllib.parse.urlencode({'query': query}).encode())
    return json.loads(body)['results']['bindings'] if body else []


def value(binding, key):
    return binding.get(key, {}).get('value')


def qid(binding, key='f'):
    return value(binding, key).rsplit('/', 1)[1]


def batches(keys, size=300):
    for i in range(0, len(keys), size):
        yield ' '.join('wd:' + key for key in keys[i:i + size])
        time.sleep(0.5)


def fetch(cache):
    os.makedirs(cache, exist_ok=True)
    labels = ' '.join(f'"{label}"@en' for label in ROOTS)
    roots = {qid(b, 'c'): ROOTS[value(b, 'l')] for b in sparql(f'SELECT ?c ?l WHERE {{ VALUES ?l {{ {labels} }} ?c rdfs:label ?l ; wdt:P279 [] . }}')}
    print('classes', roots, file=sys.stderr)
    assert roots, 'no festival classes found on Wikidata'
    found = collections.defaultdict(set)
    for root, kind in roots.items():
        # Film festivals (Q220505) and single editions (Q27968055, or anything in a series or numbered) are left out.
        for b in sparql(f'''SELECT DISTINCT ?f ?links WHERE {{ ?c wdt:P279* wd:{root} . ?f wdt:P31 ?c .
            FILTER NOT EXISTS {{ ?f wdt:P31 wd:Q220505 }} FILTER NOT EXISTS {{ ?f wdt:P31 wd:Q27968055 }}
            FILTER NOT EXISTS {{ ?f wdt:P179 [] }} FILTER NOT EXISTS {{ ?f wdt:P393 [] }} ?f wikibase:sitelinks ?links . }}'''):
            found[qid(b)].add(kind)
        time.sleep(1)
    ids = {key: sorted(kinds) for key, kinds in found.items()}
    json.dump(ids, open(f'{cache}/ids.json', 'w'))
    keys = sorted(ids)
    details, wiki, kinds, years, states, months = [], {}, [], [], [], []
    for values in batches(keys):
        details += sparql(f'''SELECT ?f ?fLabel ?fDescription ?countryLabel ?placeLabel ?c1 ?c2 ?web ?inception ?links WHERE {{
          VALUES ?f {{ {values} }} ?f wikibase:sitelinks ?links .
          OPTIONAL {{ ?f wdt:P17 ?country }}
          OPTIONAL {{ ?f wdt:P276|wdt:P131|wdt:P159 ?place . OPTIONAL {{ ?place wdt:P625 ?c2 }} }}
          OPTIONAL {{ ?f wdt:P625 ?c1 }} OPTIONAL {{ ?f wdt:P856 ?web }} OPTIONAL {{ ?f wdt:P571 ?inception }}
          SERVICE wikibase:label {{ bd:serviceParam wikibase:language "en,mul,fr,es,de,it,pt,hi,ru,ja,zh". }} }}''')
        for b in sparql(f'SELECT ?f ?t WHERE {{ VALUES ?f {{ {values} }} ?a schema:about ?f ; schema:isPartOf <https://en.wikipedia.org/> ; schema:name ?t . }}'):
            wiki[qid(b)] = value(b, 't')
        kinds += sparql(f'''SELECT ?f ?kLabel WHERE {{ VALUES ?f {{ {values} }} {{ ?f wdt:P31 ?k }} UNION {{ ?f wdt:P136 ?k }}
          SERVICE wikibase:label {{ bd:serviceParam wikibase:language "en". }} }}''')
        years += sparql(f'''SELECT ?f (MIN(YEAR(?s)) AS ?start) (MAX(YEAR(?d)) AS ?ended) WHERE {{ VALUES ?f {{ {values} }}
          OPTIONAL {{ ?f wdt:P580|wdt:P1619 ?s }} OPTIONAL {{ ?f wdt:P576|wdt:P582|wdt:P3999 ?d }} }} GROUP BY ?f''')
        states += sparql(f'''SELECT ?f ?stateLabel ?scLabel WHERE {{ VALUES ?f {{ {values} }} ?f wdt:P276|wdt:P131|wdt:P159 ?place .
          ?place wdt:P131* ?state . ?state wdt:P31/wdt:P279* wd:Q10864048 . OPTIONAL {{ ?state wdt:P17 ?sc }} FILTER NOT EXISTS {{ ?state wdt:P576 [] }}
          SERVICE wikibase:label {{ bd:serviceParam wikibase:language "en". }} }}''')
        # Usual month: "month of the year" on the festival, or the start dates of its editions.
        months += sparql(f'''SELECT ?f ?m ?d WHERE {{ VALUES ?f {{ {values} }}
          {{ ?f wdt:P2922 ?mo . ?mo rdfs:label ?m . FILTER(LANG(?m) = "en") }} UNION {{ ?ed wdt:P179|wdt:P361 ?f . ?ed wdt:P580|wdt:P585 ?d }} }}''')
    for name, data in (('details', details), ('enwiki', wiki), ('kinds', kinds), ('years', years), ('states', states), ('months', months)):
        json.dump(data, open(f'{cache}/{name}.json', 'w'))
    json.dump(sparql('SELECT ?l ?c WHERE { ?k wdt:P31 wd:Q6256 ; wdt:P625 ?c ; rdfs:label ?l . FILTER(LANG(?l)="en") }'), open(f'{cache}/countries.json', 'w'))
    json.dump(sparql('SELECT ?l ?contLabel WHERE { ?k wdt:P31 wd:Q6256 ; wdt:P30 ?cont ; rdfs:label ?l . FILTER(LANG(?l)="en") SERVICE wikibase:label { bd:serviceParam wikibase:language "en". } }'), open(f'{cache}/continents.json', 'w'))

    # Wikipedia: the intro of each article, 20 titles per request.
    # shortcut: English Wikipedia only (about 200 festivals); other languages' intros would add months for the rest.
    by_title, info = {t: q for q, t in wiki.items()}, {}
    titles = list(by_title)
    for i in range(0, len(titles), 20):
        body = get('https://en.wikipedia.org/w/api.php?' + urllib.parse.urlencode(dict(action='query', prop='extracts', exintro=1, explaintext=1, redirects=1, format='json', formatversion=2, titles='|'.join(titles[i:i + 20]))))
        query = json.loads(body).get('query', {}) if body else {}
        renamed = {x['to']: x['from'] for x in query.get('normalized', []) + query.get('redirects', [])}
        for page in query.get('pages', []):
            title = page.get('title')
            original = renamed.get(renamed.get(title, title), renamed.get(title, title))
            key = by_title.get(original) or by_title.get(title)
            if key and page.get('extract'):
                info[key] = {'extract': page['extract'], 'title': title}
        time.sleep(3)
    json.dump(info, open(f'{cache}/wpinfo.json', 'w'))


def point(text):
    match = re.match(r'Point\(([-\d.eE]+) ([-\d.eE]+)\)', text or '')
    return [round(float(match[1]), 3), round(float(match[2]), 3)] if match else None


def usual_month(dates):
    """The month most editions started in, when a clear majority of at least two dated editions agree."""
    counts = collections.Counter(int(d[5:7]) for d in dates if re.match(r'\d{4}-\d\d', d) and d[4:10] != '-01-01')
    if sum(counts.values()) < 2:
        return None
    month, count = counts.most_common(1)[0]
    return MONTHS[month - 1] if count * 2 > sum(counts.values()) else None


def month_in_text(text):
    """The usual month(s) stated in a Wikipedia intro ("held annually in July", "from June to September"), else None.
    Only present-tense sentences about a recurring event count; a month followed by a year ("July 12, 1955") is a one-off."""
    names = '|'.join(MONTHS)
    for sentence in re.split(r'(?<=[.;])\s+', text or ''):
        if not re.search(r'\b(annual|annually|every|each|yearly|is held|are held|takes? place|operates|runs|starts|is staged|performing|held for)\b', sentence, re.I):
            continue
        if re.search(r'\b(was|were) (held|staged)|\btook place|\boperated\b|\bfounded|\bestablished|\bopened\b', sentence, re.I):
            continue
        found = [m[1] for m in re.finditer(rf'\b({names})\b(?!\s*\d{{0,2}},?\s*\d{{4}})', sentence) if not re.search(r'\d{4}\s*$', sentence[:m.start()])]
        if found:
            first, last = min(found, key=found.index), found[-1]
            return first if first == last else f'{first}–{last}'
    return None


def is_festival(row):
    """Single editions slip past Wikidata's edition checks ("2019 Urdd National Eisteddfod"), and most local
    eisteddfodau are one-off Welsh music and poetry meetings, so keep only those with an English article."""
    return not re.search(r'\b(1[6-9]|20)\d\d\b', row['name']) and not ('eisteddfod' in row['name'].lower() and 'wiki' not in row)


assert usual_month(['2020-02-10T00:00:00Z', '2021-02-11T00:00:00Z', '2022-03-01T00:00:00Z']) == 'February'
assert usual_month(['2020-01-01T00:00:00Z', '2021-01-01T00:00:00Z']) is None
assert month_in_text('The festival is held annually in July in Avignon.') == 'July'
assert month_in_text('It takes place every year from late August to September.') == 'August–September'
assert month_in_text('It was founded in May 1947.') is None
assert month_in_text('It has been held every year between March and June in the Festival Hall.') == 'March–June'
assert month_in_text('It is held every year between 10 July and 25 August.') == 'July–August'
assert month_in_text('The program opened on July 12, 1955, and runs each summer.') is None
assert month_in_text('The theatre operated from December 2006 through November 2007.') is None
assert month_in_text('It takes place in the Dean Crowe Theatre, Athlone, each May.') == 'May'


def founded_in(text):
    found = re.search(r'\b(?:founded|established|first held|inaugurated|launched|created|started|began)\b[^.]{0,30}?\bin (1[89]\d\d|20\d\d)\b', text or '', re.I)
    return int(found[1]) if found else None


assert founded_in('It was founded in 1985 by X.') == 1985 and founded_in('It has been held in Goa since 2004.') is None


def build(cache, root=None):
    root = root or SHARD
    load = lambda name, default=None: json.load(open(f'{cache}/{name}.json')) if os.path.exists(f'{cache}/{name}.json') else default
    ids, wp, wiki = load('ids'), load('wpinfo', {}), load('enwiki', {})
    assert ids, f'nothing fetched in {cache}'
    centres = {value(b, 'l'): point(value(b, 'c')) for b in load('countries', [])}
    continents = collections.defaultdict(list)
    for b in load('continents', []):
        continents[value(b, 'l')].append(value(b, 'contLabel'))

    def region(country):
        if country == 'India':
            return 'India'
        if country in EXTRA_REGION:
            return EXTRA_REGION[country]
        if country in MIDDLE_EAST:
            return 'Middle East'
        for preferred in ('Europe', 'Africa', 'South America', 'North America', 'Asia', 'Indian subcontinent', 'Oceania', 'Insular Oceania', 'Eurasia'):
            if preferred in continents.get(country, []):
                return {'South America': 'Latin America', 'North America': 'North America' if country in NORTH else 'Latin America',
                        'Indian subcontinent': 'Asia', 'Insular Oceania': 'Oceania', 'Eurasia': 'Europe'}.get(preferred, preferred)
        return 'Other'

    kinds = collections.defaultdict(list)
    for b in load('kinds', []):
        kinds[qid(b)].append(value(b, 'kLabel') or '')
    states = collections.defaultdict(set)
    for b in load('states', []):
        label = value(b, 'stateLabel')
        if label and not re.fullmatch(r'Q\d+', label):
            states[qid(b)].add((label, value(b, 'scLabel')))
    named_month, dates = {}, collections.defaultdict(list)
    for b in load('months', []):
        if value(b, 'm') in MONTHS:
            named_month.setdefault(qid(b), value(b, 'm'))
        elif value(b, 'd'):
            dates[qid(b)].append(value(b, 'd'))
    years = {qid(b): b for b in load('years', [])}

    festivals = {}
    # Sorted so that festivals with several places or countries pick the same one on every run.
    for b in sorted(load('details', []), key=lambda b: json.dumps(b, sort_keys=True)):
        row = festivals.setdefault(qid(b), {'id': qid(b)})
        for key, field in (('name', 'fLabel'), ('desc', 'fDescription'), ('country', 'countryLabel'), ('city', 'placeLabel'), ('url', 'web')):
            text = value(b, field)
            if text and not re.fullmatch(r'Q\d+', text):
                if key == 'country' and row.get('country') in FORMER:
                    row['country'] = text  # prefer the present-day country
                row.setdefault(key, text)
        row.setdefault('ll', point(value(b, 'c1')) or point(value(b, 'c2')))
        row.setdefault('links', int(value(b, 'links') or 0))
        year = re.match(r'\d+', value(b, 'inception') or '')
        if year:
            row.setdefault('since', int(year[0]))

    now = int(time.strftime('%Y'))
    result, about = [], {}
    for key, row in festivals.items():
        if not row.get('name') or not row.get('country'):
            continue
        if not row.get('ll'):
            row.pop('ll', None)
            if centres.get(row['country']):
                row['ll'], row['approx'] = centres[row['country']], True  # placed at the country centre
        row['region'] = region(row['country'])
        if row.get('city') == row['country']:
            del row['city']
        names = {label for label, country in states[key] if country == row['country'] and label != row['country']}
        if names:
            row['state'] = STATE_NAMES.get(min(names, key=lambda name: (len(name), name)), min(names, key=lambda name: (len(name), name)))
        page = wp.get(key, {})
        text = page.get('extract', '').strip()
        if text and page.get('title') not in (row.get('city'), row['country']):
            about[key] = ' '.join(re.split(r'(?<=[.!?])\s+', text)[:3])  # the full intro is searched for a month; three sentences are shown
            row['wiki'] = 'https://en.wikipedia.org/wiki/' + urllib.parse.quote(page['title'].replace(' ', '_'))
        elif key in wiki:
            row['wiki'] = 'https://en.wikipedia.org/wiki/' + urllib.parse.quote(wiki[key].replace(' ', '_'))
        haystack = ' '.join([row['name'], row.get('desc', '')] + kinds[key])
        row['types'] = sorted(set(ids[key]) | {name for name, pattern in TYPES if re.search(pattern, haystack, re.I)}, key=[t for t, _ in TYPES].index)
        month = named_month.get(key) or usual_month(dates[key]) or month_in_text(text)
        if month:
            row['month'] = month
        b = years.get(key, {})
        if not row.get('since'):
            start = value(b, 'start')
            start = int(start) if start else founded_in(text)
            if start and 1800 <= start <= now:
                row['since'] = start
        ended = value(b, 'ended')
        if ended and int(ended) <= now:
            row['status'], row['ended'] = 'defunct', int(ended)
        if is_festival(row):
            result.append(row)
    result.sort(key=lambda r: (-r['links'], r['name']))
    # A scheduled run that lost batches to rate limits must not shrink the published list.
    previous = os.path.join(root, 'festivals.json')
    if os.path.exists(previous):
        before = json.load(open(previous))['count']
        if len(result) < before * 0.95:
            sys.exit(f'Refusing to write {len(result)} festivals over {before}: the fetch looks incomplete')
        # Keep last run's descriptions where Wikipedia rate-limited this one.
        old = json.load(open(os.path.join(root, 'about.json')))
        about = {**{k: v for k, v in old.items() if k != 'count' and k in festivals}, **about}
    os.makedirs(root, exist_ok=True)
    about = dict(sorted(about.items()))
    about['count'] = 0  # counted in festivals.json
    json.dump(about, open(os.path.join(root, 'about.json'), 'w'), ensure_ascii=False, separators=(',', ':'))
    json.dump({'source': 'Wikidata (CC0) and English Wikipedia (CC BY-SA 4.0)', 'retrieved': time.strftime('%Y-%m-%d'), 'count': len(result), 'festivals': result},
              open(os.path.join(root, 'festivals.json'), 'w'), ensure_ascii=False, separators=(',', ':'))
    print(len(result), 'festivals,', sum('month' in r for r in result), 'with a usual month,', sum(r.get('status') == 'defunct' for r in result), 'no longer held')


if __name__ == '__main__':
    if len(sys.argv) > 2:
        {'fetch': fetch, 'build': build}[sys.argv[1]](sys.argv[2])
    else:
        cache = sys.argv[1] if len(sys.argv) > 1 else '.cache/festivals'
        fetch(cache)
        build(cache)
