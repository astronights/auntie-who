# Family titles

A mobile-first website that tells each person in a family what to call every other relative, in Mandarin and Hokkien. The working name is set in `public/config.js`.

**Now: Phase 1, a demo with one made-up family.** No accounts, database or payments.

## Run it

Needs Node 20 or newer. There is nothing to install.

    npm start                 # then open http://localhost:3000
    HOST=0.0.0.0 npm start    # also lets a phone on the same Wi-Fi open it
    npm test

The site is the `public/` folder, served as it is, with no build step.

## Where things are

| File | What it holds |
| --- | --- |
| `public/config.js` | Name, languages, which greetings to show |
| `public/data/demo-family.json` | Family facts only, never titles |
| `public/data/titles/*.json` | Titles and greetings, one file per language |
| `public/lib/kinship.js` | Finds how two people are related |
| `public/lib/titles.js` | Looks that up in a language file |
| `public/app.js` | The screens |

## Correcting a title

`npm run review-sheet` writes every title and greeting to `docs/title-review.md`, ready to paste into another AI for review.

Find it in `public/data/titles/zh.json` (Mandarin) or `nan.json` (Hokkien) and edit the text. `paths` says who it is for: `F yB W` is father's younger brother's wife. The letters are explained at the top of `kinship.js` and `titles.js`.

Change `"status": "unchecked"` to `"checked"` only when a fluent speaker has confirmed that title. A test currently insists that everything is unchecked; remove that line when the first ones are confirmed.
