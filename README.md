# StageFest Guide

**A free guide to theatre, dance, opera and puppetry festivals around the world, starting with India: where they happen, when they usually run, and which are on about now.**

Open it here: **https://omshivaprakash.github.io/stagefest-guide/**
Works on any phone or laptop. No account, no ads, no tracking. Install it like an app and it keeps working offline after your first visit.

It is a sister of **[FilmFest Guide](https://omshivaprakash.github.io/filmfest-guide/)** (film festivals) and **[LitFest Guide](https://omshivaprakash.github.io/litfest-speaker-guide/)** (literature festivals), and is built the same way.

## What you can do with it

| You want to… | Where to go |
|---|---|
| See how many festivals there are, what is on about now and what is next in India | **Overview** |
| See which festivals usually run this month and in each of the next twelve | **Calendar** |
| Find a festival by country, state, city or usual month, or search by name | **Festivals** |
| Browse Indian theatre and dance festivals | **India** |
| See where festivals are on a world map, and counts by country | **Map** |
| Browse festivals that are no longer held | **No longer held** |
| Narrow everything to theatre, dance, opera, puppetry, street and circus, fringe or children's festivals | The type chips under the title |
| Use the menus in Kannada (ಕನ್ನಡ) or Hindi (हिन्दी) | The language buttons on the Overview or in **About** |

Links are shareable: `#calendar`, `#festivals`, `#india`, `#map`, `#past` open a tab and `?type=Dance` keeps a type.

## Dates: usual months only

Festival dates move every year. The guide keeps only the **usual month** (from Wikidata, past editions, the festival's Wikipedia article, or for Indian festivals the linked source) and never invents exact dates. "Likely on now" and "dates TBC" mean just that. Check the festival's own site before you travel.

## Where the data comes from

| Source | What | How often |
|---|---|---|
| [Wikidata](https://www.wikidata.org/) (CC0) and English Wikipedia (CC BY-SA 4.0) | World theatre, dance, opera and puppetry festivals: place, state, founding and closing years, usual month, opening lines | Weekly, `tools/extractors/festivals` via `.github/workflows/festivals.yml` |
| Hand list, `data/india/india.json` | Indian festivals Wikidata lacks, each with a source link for its usual month | By hand |

The Data tab shows when each source last changed. Extractors run on GitHub Actions through the shared `.github/workflows/extract.yml` and only commit when the data changed. `check.mjs` validates the data on every push.

**Add an Indian festival:** add a row to `data/india/india.json` with `id`, `name`, `city`, `state`, `types`, `month` (usual month or months, e.g. `January–February`) and `source` (a page that says when it is held). Open a pull request or [an issue](https://github.com/omshivaprakash/stagefest-guide/issues/new).

## Run it locally

It is plain files. Serve the folder with any static server, for example `python3 -m http.server`, and open http://localhost:8000/.

## Licence

Code: MIT (see `LICENSE`). Data: CC BY 4.0 where we hold rights, see [LICENSE-DATA.md](LICENSE-DATA.md).
