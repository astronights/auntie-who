# Working notes

Each relative opens a shared link, taps their name, and sees what to call everyone. First market: Chinese families in Singapore and Malaysia, for Chinese New Year on 6 February 2027. See README.md for running it and the file layout.

## Phases: stop for the owner's review after each
1. Demo with a made-up family. Done.
2. Built, awaiting review and going live (docs/going-live.md). Real families: create, edit, share by WhatsApp, family title edits (always win), "make one for your other side", privacy features, deploy. Check current hosting and database docs and terms first.
3. Only if 10 families lead to 3 new ones by 20 January 2027: recordings, paid unlock (about S$9.90), Stripe in test mode. The poster was moved forward to Phase 2 at the owner's request and is free for now.

Hindi was added on 26 December 2026 at the owner's request, ahead of the 20 January check. Count Chinese and Hindi families together unless the owner says otherwise.

Later, not now: Teochew, Cantonese, Malay, Tamil, mixed-language families, weddings. Do not block them.

## Rules
- Store facts only (people, parents, couples, sex, sibling birth order, who is older). Never store a calculated title.
- Never guess. Missing fact: show the possible titles and ask. Path not covered: say so.
- Titles live in data files, one per language. No language-specific words in the logic.
- Only a fluent speaker's confirmation makes a title "checked".
- Everyday Singapore and Malaysia usage over textbook terms, with alternatives.
- Collect no birthdays, phone numbers or addresses. No trackers, except GoatCounter on the public pages (owner's choice, 26 December 2026), never on a family's page. All visits count as one line there, `countedAs` in `config.js` (owner's choice, 28 December 2026). No secrets in the repo.
- Real family pages: unguessable view link, separate edit link, noindex, deletable.
- Large text, large tap targets, strong contrast. Test at 375px wide.
- The product name is Auntie Who (owner's choice, 26 December 2026). In the site it is written only in `public/config.js`. Do not tie name or look to one festival.
- Never claim in public copy to be the first or only one.
- Ask the owner before spending money, deploying publicly or taking live payments. Explain in plain language, with click-by-click steps.

## Decisions
- Cousins are compared by age, which birth order cannot give. The `older` list stores "A is older than B".
- For a husband's or wife's relatives with no title of their own, use what the spouse says (`followSpouse`).
- Hosting: Cloudflare Workers with static assets, plus D1 for real families (owner's choice, 26 December 2026). Cloudflare's docs recommend Workers over Pages for new projects. Vercel is only for viewing the demo; its free plan is non-commercial.
- Free limits checked on that date: 100,000 Worker requests a day (static files are free and do not count), 5 million D1 rows read and 100,000 written a day, 500 MB per database, 7 days of recovery. Over the daily limit, queries fail until midnight UTC, so index lookups and keep a family to one read.
- Titles are being reviewed by another AI, not a relative. Use `npm run review-sheet` to make the sheet. An AI review can correct a title but does not make it "checked". One AI review of all three languages was applied on 27 December 2026; every title stays "unchecked".
- First families will come from Reddit and Instagram, not from people the owner knows.
- A family is one row of JSON in D1, saved whole with a version number so two editors cannot overwrite each other. It is scrambled in the browser first (`secret.js`), so only the page can check it, with `validate.js`, on saving and on opening.
- Neither the owner nor the host can read families in the database. The view key sits after `#` in the view link and is made one way from the edit key, which sits after `#` in the edit link. The server only ever sees a separate edit proof and stores its hash. Never send, log or store either key. A lost link cannot be recovered.
- Changing how links or scrambling work breaks every family already saved. Add a new format number in `secret.js` instead.
- The privacy notice (`screens/privacy.js`) must match what is really saved. Update both together.
- Relatives are linked only through parents and couples. When a link has no name (a sibling added before any parent, or a removed grandparent), a `hidden` person holds it, and is dropped when no longer needed.
- A family's own title is stored for one pair of people, or for a path, which covers everyone under the same rule in the title file.
- Counts are daily totals only. A family counts when it reaches 3 people. `countStep` in `store.js` adds the steps only the page can see (owner's choice, 28 December 2026): it sends the step's name and nothing else, never an id. No admin page: one query in docs/going-live.md. No screen recording tools.
- The size limit is 60 people. The free limit of 15 belongs to Phase 3 and is not confirmed.
- Inside the scrambled family: `bundle` (layout number), `kind` (only `family` so far), `languages`, `title` and `style` (layout 2), then the facts. New family features and display choices go here, never finished drawings. `tests/bundles/` holds one saved family per layout; never edit those.
- Outside it, in their own tables when needed: payments (families could fake a mark in their own bundle) and lists of recordings (files go in R2, scrambled). Popularity of languages can only come from anonymous daily counts.
- `updated_on` is the day of the last change. How long to keep unchanged families is not decided; two years was suggested. Nothing deletes them yet.
- Look: clean and a bit festive, never cartoony (owner's words). White ground, deep red and gold, round seals with the title inside. No drawn faces, mascots, grass or bubbly lettering.
- Keep screens minimal (owner's words: too much happening, too many options). One main action per screen; rare things wait behind a tap. Front page: headline, sample tree (said plainly to be a demo), one button. Trees made on this device are not shown there (owner's choice, 27 December 2026), only behind a tap on the start page. New tree: family name (may be empty), your name, sex and culture. Think twice before adding a visible control.
- The tree is the main screen. Seven looks. Top down: `lantern` (Lanterns, the default for new trees and the front page, owner's choice 27 December 2026), `river` (Rivers), `metro` (Metro), `clean` (shown as Classic), `code` (Code). Growing upwards: `garden` (Blossom), `space` (3D garden). `STYLES` in `tree/draw.js` holds each one's name, spacing and paper. The owner wants top-down designs that look like nothing else (27 December 2026). The keys are saved inside families, so change the shown names in `tree/draw.js`, not the keys. Only the organiser picks the look.
- A new tree opens on six short steps (`firstSteps` in `lib/edit.js`): your parents, your brothers and sisters, then the same for Dad and Mum. Every step can be skipped and the steps are in the address, so nothing extra is stored. Brothers and sisters are added as older or younger, not by birth order, which is optional.
- Lanterns has four grounds (`COLOURS` in `tree/draw.js`), open to every culture and shown as dots only while Lanterns is chosen. It changes the tree and poster, not the page's buttons. The culture's own colour is never stored, so it follows a change of culture; a chosen one stays.
- Anything to say is drawn one way (`phrase` in `screens/family.js`): the words, how to say them, the meaning, a round sound button. The title and the everyday greeting share one card; festival greetings and other words wait behind one tap. The owner asked for one unified interface (27 December 2026).
- Sound is the phone's own voice, so it is missing on some phones and always for Hokkien. Recordings are Phase 3.
- “Does this look wrong?” emails the title and the relationship through the contact form, never a name or which family. The first steps end by offering the family link, then the private edit link.
- The picture for shared links (`public/share.png`) is the same on every page. No web manifest: it would make a family page saved to a phone open the front page.
- Two people can have the same name. Wherever someone picks a person by name, `whichOne` in `lib/edit.js` adds who they are, such as “Raj’s daughter”.
- While editing, the tree shows titles as the first person would say them, so there is no separate titles screen.
- The front page's words can be playful (owner's choice). The pages where people add or look up family stay plain.
- The front page has no culture switch (owner's choice, 26 December 2026). The country picks the sample: the Chinese one for mainland China, Singapore, Malaysia, Taiwan, Hong Kong and Macau, the Hindi one for India, the Korean one for South Korea, and elsewhere an English one that lists one language per culture on tapping. The samples show one language each (Mandarin, not Hokkien); the Mandarin and Hokkien switch is for real families. `/?sample=hindi` or `/?sample=chinese` asks for one, for posts. The country is never stored.
- One title language shows at a time, with a switch.
- Everything specific to one culture sits in `cultures` in `config.js`, its title files, its sample family, and one colour block in `styles.css` under its id. A family's languages say which culture it is. One culture per tree; it can be changed at any time, because only facts are stored. A family's own titles stay with the language they were typed for.
- The family's name is part of every design, on screen and on the poster (`tree/sign.js`): a door board for Lanterns, floating on water for Rivers, a station sign for Metro, a name plate for Blossom, lettering round the garden for 3D, a line of code for Code, a ruled heading for Classic. A new design needs its own. The front page leaves it out on phones, where there is no room.
- The family's name is edited in place, in the header, and the sign follows the typing. Tapping the sign starts it too. Culture is a dropdown on the family panel and the start page, so more cultures take no more room. Designs and lantern colours have their own panel, behind a Design button on the tree (owner's choices, 27 December 2026). An unnamed family is shown as "<first person>’s family", which is not stored.
- Korean was added on 28 December 2026 at the owner's request, checked by three AI reviewers and no fluent speaker. The sibling, in-law, aunt, uncle and grandparent words were also compared with the National Institute of Korean Language's 2011 standard and 2020 guide. Where they disagreed, the politer word leads and the others are alternatives. Relatives it has no safe word for (such as a wife's cousins) show no title, and `followSpouse` is off, because a husband must not copy his wife's words. Changing its words means making `hangul.woff2` and `tests/fonts/hangul.txt` again. A Korean speaker on Reddit went through both views on 28 December 2026 and asked for four things, all done: words are not cut in the middle on the tree (`lines` in the title file), younger siblings and cousins are called by name (`byName`), older cousins carry a note, and name + 씨 shows on the main card (`afterName`). They did not confirm each word, so titles stay "unchecked". Arabic was asked for too; it waits until after 20 January.
- A title can depend on who is speaking (`by`) and on the relative being married (`married`). A family's own word for such a title is saved for one pair only, because a path does not say either. A Hindi younger brother's wife is बहू when a man speaks and भाभी when a woman does.
- Never use a word that is rude to someone's face as what to say to them (साला is a note, or for people called by name).
- The poster is only the drawing and the site's name: no subtitle and no colour key (owner's choice, 27 December 2026).
- One drawing (`tree/draw.js`) serves the screen, previews and poster. It is plain SVG, 3D included, with no library. Posters are made on the device and never uploaded.
- Share has one dropdown, “Who is it for?”: everyone, or one person. A person's link has `for/<their id>` after the key (`madeFor` in `app.js`). It only ever shows the tree as them, with no “Change”, and stops working if they are removed (owner's choice, 27 December 2026). The page does this, not the scrambling: the link still holds the family's key, so never describe it as locked or private to that person.
- The line about names being scrambled sits just above the buttons that send the family's link, because a visitor said trust is what would stop them there (28 December 2026). The same promise is under the name box on the start page, where names are first typed, and in the front page's foot on phones too (29 December 2026).
- A link can be turned off under Share (owner's choice, 29 December 2026). The family moves to a new address with new keys (`moveFamily`), in one database step, and every old link stops, the edit link included. The page picks the new address and remembers it first, so a dropped connection cannot lose a tree. It is not counted as a new family.
- Every sample has both an older and a younger brother of Dad's, so visitors can compare the two words (29 December 2026).
- “See everyone” on the tree has a zoom-out icon, not four corners, which a visitor took for a broken full screen button (28 December 2026). It shows only when someone is out of view.
- The list view is only on the page relatives open, where it is easier than the tree for older people. The editing page has no list (owner's choice, 27 December 2026).
- `/check` is where people who speak a language say whether titles sound right (owner's choice, 28 December 2026). It uses one big made-up tree (`lib/check.js`), one kind of relative each, and is kept apart from real families. It stores totals only: title, answer, and any word typed. Answers never change a title; the owner reads them with a query in docs/going-live.md. From 5 agreeing, with at least 5 for every one who says something else, the site says how many speakers agree. That is not "checked". An answer is tied to the line of the title file and its word (`titleKey`), so a changed word starts from nothing.
- Every push to `main` updates the live site.
- The owner's own name and email must not appear on the site, in the repo or in public posts (26 December 2026). Contact is a form: the Worker emails it to a Cloudflare secret, `CONTACT_TO`, and stores nothing. It shows only when that secret and the `EMAIL` binding exist, and must be on before families are invited.
