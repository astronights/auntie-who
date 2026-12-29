# Family titles

A mobile-first website that tells each person in a family what to call every other relative, in Mandarin, Hokkien, Cantonese, Hindi, Bengali or Korean. The name is set in `public/config.js`.

**Now: Phase 2, real families.** Built and tested on a computer, not live yet. See `docs/going-live.md`.

## Run it

Needs Node 22 or newer.

    npm install
    npm start       # then open http://localhost:3000, with a local test database
    npm test

There is no build step. Cloudflare serves `public/` and runs `worker/index.js`.

## Where things are

| File | What it holds |
| --- | --- |
| `public/config.js` | Name, link preview text, and the cultures: languages, greetings and sample family for each |
| `public/data/demo-family*.json` | The made-up families, one for each culture: facts only, never titles |
| `public/data/titles/*.json` | Titles and greetings, one file per language |
| `public/lib/kinship.js` | Finds how two people are related |
| `public/lib/titles.js` | Looks that up in a language file. A family's own words win |
| `public/lib/edit.js` | Adding, changing and removing people |
| `public/lib/validate.js` | What may be saved |
| `public/lib/secret.js` | Scrambles families before they are saved, and makes the keys in the links |
| `public/tree/` | The tree: where people stand (`layout.js`), the drawing and the looks (`draw.js`), tapping, zooming and spinning (`stage.js`) |
| `public/fonts/` | Figtree, LXGW WenKai (Chinese), Gowun Batang (Korean), Noto Serif Devanagari and Noto Serif Bengali, all free to use. The Chinese and Korean ones are cut down to the letters in the title files, so after a new word run `python3 scripts/letters.py <folder>` |
| `public/screens/` | Front page, what relatives see, editing, the poster |
| `public/lib/check.js`, `public/screens/check.js` | The title check at `/check`: its big made-up family, and the questions |
| `worker/index.js` | Server: pages, saving, private edit links, counts |
| `db/schema.sql` | Database tables |

## Correcting a title

`npm run review-sheet` writes every title and greeting to `docs/title-review.md`, ready to paste into another AI for review.

`node scripts/share-picture.js` redraws the picture shown when a link is shared (`public/share.png`) and the phone icons. It needs Playwright, and the site running on port 3000. Run it after changing the name or headline.

Find it in `public/data/titles/zh.json` (Mandarin), `nan.json` (Hokkien), `hi.json` (Hindi) or `ko.json` (Korean) and edit the text. `paths` says who it is for: `F yB W` is father's younger brother's wife. `by` says whether a man (`m`) or a woman (`f`) is speaking, and `married` needs the relative to have a husband, wife or child in the tree. The letters are explained at the top of `kinship.js` and `titles.js`.

Change `"status": "unchecked"` to `"checked"` only when a fluent speaker has confirmed that title. A test currently insists that everything is unchecked; remove that line when the first ones are confirmed.
