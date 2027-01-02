# Cloudflare deployment — 2026-10-09

- App: https://hadimar-api.n6378056.workers.dev/
- Frontend address redirects to the app: https://hadimar-web.n6378056.workers.dev/
- Account: ba924da36f2ffc3839e8d323000b66b4
- D1: hadimar / b05dc9d7-1594-48dd-806d-cb94957b5cb9 (APAC)
- R2: hadimar-media
- Allowed learner: n6378056@gmail.com

Cloudflare Access protects all traffic at the app address. The API also validates
Access tokens and the learner email. The API Worker forwards authenticated page
and asset requests to the separate frontend Worker through its FRONTEND service
binding. Browser API requests use the same origin. No custom domain is needed.

The production frontend uses `VITE_API_URL=/` in ignored `.env.production`.
Deploy the frontend Worker before the API Worker.

## Collection transfer

The local export was copied into the empty production database. The transfer
preserved 31 decks, 1,058 cards, 1,058 progress records, one review, three answer
attempts, settings, and scheduler configuration. The export contained no media
files. Remote database counts confirmed the transfer.

The backup is `output/pre-cloudflare-transfer.json`. The database verification
is `output/cloudflare-transfer-verification.json`. Both remain local and ignored.

## Verification

All six end-to-end tests passed. The tests cover imports, review persistence,
multiple devices, audio, answer evaluation, multiple choice, and interface flows.
The production login requires the learner to complete Cloudflare Access sign-in.
Authenticated production use still needs that browser check.

Jev credentials are not configured. Multiple choice and manual recall remain
available without AI credentials.

## Study menu update

Deployed category filters, reveal-only flashcards, synced favorites, shuffle,
skip, individual study from Library search, device pronunciation, and confirmed
progress reset. Category selection preserves existing card IDs and schedules.
The new E2E scenario covers the N5 import, category scoping, a second device,
skipping without changes, rating persistence, and reset cancellation/confirmation.
Screenshots: `output/category-flashcards.png` and `output/category-menus-mobile.png`.

## Baking Lesson 3 — 2026-10-25

Added **Baking · Lesson 3: Mixing, folding, and batter consistency** under the
Baking collection at https://hadima.app/. The lesson contains 34 cards across
seven categories, with Japanese readings, romaji, grammar notes, and classroom
dialogue. Both Aoede and Charon have recordings for all 34 prompts.

Deployed 54 new audio assets to the frontend Worker. Applied
`0006_baking_lesson_03.sql` to production D1. The collection now contains 33 decks,
1,122 cards, and 1,122 progress records. Existing reviews remain at 299.

The build passed. Browser checks covered lesson search, category filters,
correct and incorrect choices, audio playback, saved reviews after reload, and
the mobile layout. A migration rehearsal preserved every existing payload.
Production queries confirmed all 34 card payloads and their initial schedules.
A fresh production browser session requires Google sign-in through Cloudflare Access.

Evidence: `output/playwright/lesson3-verification.json`,
`output/playwright/lesson3-classroom-mobile.png`, and
`output/deploy/lesson3-production-verification.json`.
The production backup is `output/deploy/pre-lesson-03.sql`.

## Baking Lesson 4 — 2026-10-26

Added **Baking · Lesson 4: Rolling, folding, and handling pastry dough** under
the Baking collection at https://hadima.app/. The lesson contains 36 cards across
seven categories. It includes readings, romaji, grammar notes, meat-pie and
croissant instructions, and speaking practice. Both pronunciation voices cover
all 36 prompts.

Deployed 67 new audio assets to the frontend Worker. Applied
`0007_baking_lesson_04.sql` to production D1. Production now contains 34 decks,
1,158 cards, and 1,158 progress records. All 1,122 earlier progress records match
the backup. Existing reviews remain at 304 and answer attempts at 270.

The build passed. Browser checks used an isolated copy of the production
collection. They covered lesson search, category filters, correct and incorrect
choices, reveal mode, saved reviews after reload, audio playback, and the mobile
layout. Production queries confirmed all 36 card payloads and their initial schedules.

Evidence: `output/playwright/lesson4-verification.json`,
`output/playwright/lesson4-croissant-mobile.png`, and
`output/deploy/lesson4-production-verification.json`.
The production backup is `output/deploy/pre-lesson-04.sql`.

## Interface redesign — 2026-11-27

Deployed commit `413a0db` to both Workers at https://hadima.app/. The frontend
Worker is version `71b962fe`. The API Worker is version `6c933f9a`.

The release adds the sidebar layout with tabs, the collapsible and resizable
sidebar, the Trash page, the new Today page with lesson suggestions, compact
Library rows, the sticky study bar, and the new rating colours. The themes are
now Light, Dark, and Village of Hollows. `/api/stats` also returns a `struggling`
count for each deck.

The learner applied `0008_retire_themes.sql` to production D1. It moves Night to
Dark, and Sage, Plum, and Pastel to Village of Hollows. Production has no pending
migrations.

The build and typecheck passed. Of the six end-to-end tests, large-import and
multiple-choice pass. The other four stop at steps that were already broken
before this release: the seeded baking lessons, the removed assessment
correction control, the "Notes" disclosure, and the "Skip" button.
Production was not opened, because Cloudflare Access needs the learner's sign-in.

## Progress page — 2026-11-27

Deployed commit `c9aee8f` to both Workers at https://hadima.app/. The frontend
Worker is version `fc84bac5`. The API Worker is version `0ef13608`.

The Progress page shows a year heatmap with streaks, weekly effort, recall on
due cards against the 90% target, an FSRS estimate of what the learner knows,
and a lesson timeline. The new `GET /api/progress?deck=ID` endpoint computes it
from the stored reviews. Study time is an estimate from the gaps between reviews.

The typecheck passed. Large-import and multiple-choice pass. Headless checks in
Light, Dark, and Village of Hollows found no console errors and no horizontal
overflow at 1440px, at 375px, or at 320px with 200% text.

## Study speed, colour-blind ratings, and chart accents — 2026-11-27

Deployed commit `5d3d076` to both Workers at https://hadima.app/. The frontend
Worker is version `adc7a81d`. The API Worker is version `161d17fa`. No
migration was needed.

- Answers show in about 14 ms. Choices, and typed answers without an
  evaluator, are graded in the browser. Answers and ratings save through an
  ordered outbox on the device, and the next card shows at once.
- Rating colours stay distinct with deuteranopia, protanopia, and tritanopia.
- The sidebar keeps Settings and Trash fixed; the Decks heading adds decks;
  new tabs open on New cards. Confirmations are toasts.
- Charts on Today and Progress use a pickable accent colour. Settings store
  `chartAccentId`; null uses the theme's accent.
- The prompt's audio is a large Play audio button, and Enter plays it.

The typecheck passed. Large-import and multiple-choice pass. The interface test
passes its theme contrast, narrow layout, and text resize checks, then stops at
the old "Notes" step. An open tab from before this release shows the connection
as interrupted until it reloads, because the new settings field is unknown to it.

## Progress switches — 2026-11-27

Deployed commit `fa3cf03` to the frontend Worker only. The frontend Worker is
version `b87ff83c`. The API Worker stays at `161d17fa`, because the commit
changes only `styles.css`.

The Chart/Table, Reviews/Minutes/New cards, and lesson sort switches on the
Progress page now match the deck and range filter pills: a surface pill with a
thin ring, 38px high, and the selected fill on the chosen option.

The typecheck passed. The build used `VITE_API_URL=/`, and its JS has no local
API address. The JS bundle is byte-identical to `adc7a81d`; only the CSS changed.
Headless checks in Light, Dark, and Village of Hollows found no console errors
and no horizontal overflow at 1440px or 375px.
Production was not opened, because Cloudflare Access needs the learner's sign-in.

## Main in sync with production — 2026-11-27

Merged the chart-accent branch into main (fast-forward to `9e00615`) and deployed
main to both Workers. The frontend Worker is version `8d41b6b4`. The API Worker is
version `7209f0ce`. The production build contains no local API address.

## Audio speed beside the play button — 2026-11-27

Deployed `05bd6c9`. The playback speed joins the prompt's play button, and the
reading toggle and the favorite star move to the card's top row. The floating
pill under the card is gone. The frontend Worker is version `6c5b955e`. The API
Worker is version `1387252f`. The production build contains no local API address.

The typecheck passed. Headless checks in Light, Dark, and Village of Hollows found
no horizontal overflow at 1280px or 375px. The multiple-choice and large-import
end-to-end tests passed. The interface and reference-menus tests passed the
layout, accessibility, and favorite steps, then stopped at their earlier "Notes"
and "Skip" steps, which fail for reasons unrelated to this change.

## Notes, Skip, and assessment correction — 2026-11-27

Deployed `359b4c0`. The answer view shows card notes again, Skip sits under the
ratings, and a learner can correct a disputed assessment. Background queue loads
no longer move the focus. At 320px with 200% text, the Progress range filter and
the Settings panels wrap. The frontend Worker is version `513eafdc`. The API
Worker is version `11dd08da`. The production build contains no local API address.

The Baking lesson migrations `0003`, `0004`, `0006`, and `0007` now add content
only when the Baking collection exists. Production applied them before, so D1
does not run them again, and production data does not change. A new database no
longer gets orphan lesson decks.

All six end-to-end tests passed. The typecheck passed.

## One study bar and Radix chart accents — 2026-11-28

Deployed `cd556c8`. The study screen has one bar: back, the deck name, the answer
format, and the count, over a thin line of progress. The deck name opens the study
options, where a deck row selects and applies in one click. The session timer is
removed. The Blue, Teal, Violet, Rose, and Amber chart accents use the Radix
scales. The frontend Worker is version `f2ba5121`. The API Worker is version
`526e4bee`. The production build contains no local API address.

All six end-to-end tests passed. The typecheck passed.

## Wide study options — 2026-11-28

Deployed `4883069`. The study options panel hangs from the study bar at the full
width of the bar. Practice is one row. Collection, Category, Shuffle, and Apply
are in the left column, and the decks of the collection are in the right column.
On a phone the panel uses one column. The frontend Worker is version `b0b53153`.
The API Worker is version `cdc07d6d`. The production build contains no local API
address.

All six end-to-end tests passed. The typecheck passed.

## Select lists, deck search, and speed steps — 2026-11-28

Deployed `35fbfc9`. Collection, Category, the assessment correction, and the
Progress deck filter use the app's own select list. The deck list in the study
options has a search field. The speed control has a slower and a faster button,
the steps 0.6×, 0.8×, 1×, 1.25×, and 1.5×, and the `<` and `>` keys. The frontend
Worker is version `3a665e9c`. The API Worker is version `7a58bbbf`. The production
build contains no local API address.

This deploy also fixes a fault from the study bar deploy `cd556c8`. The deck list
rows shared the class name `deck-row` with the sidebar rows, which pushed the
sidebar lessons to the right. The deck list rows now use `deck-option`.

All six end-to-end tests passed. The typecheck passed.

## Genki I Lessons 8 to 12 and a closed deck tree — 2026-11-30

Deployed `187d17f`. Added the **Genki I** collection: three decks for each of
Lessons 8 to 12 (Words 1, Words 2, and Grammar), with 415 cards. Each card has a
reading and romaji. Applied `0009_genki_1_lessons_08_12.sql` to production D1.
Production now contains 50 decks, 1,573 cards, and 1,573 progress records.
Reviews remain at 380 and answer attempts at 341. The migration adds content
only to a database that already has decks.

The sidebar deck tree starts closed. The expand button is 32 px wide and shows
its own hover target. The frontend Worker is version `49884fa5`. The API Worker
is version `5cf71b0b`. The production build contains no local API address.

All six end-to-end tests passed. The typecheck passed. The production backup is
`output/deploy/pre-genki-1.sql`.

## Genki I recordings — 2026-11-30

Deployed `042dc67`. Added Aoede and Charon recordings for the 241 new Genki I
prompt readings: 482 MP3 files, uploaded as frontend assets. Every Japanese
prompt in the collection now has a recording in both voices. A full-width slash
in a reading is now a pause, like an ASCII slash. A Japanese prompt without a
cached recording now uses the device voice instead of showing an error. The
frontend Worker is version `ef06b8da`. The API Worker is version `ccaf9872`.
Production served sample recordings, including `〜度`, as valid MP3.

All six end-to-end tests passed. The typecheck passed.

## Genki I Japanese drills — 2026-12-07

Deployed `19c3a85`. The 53 Genki I grammar cards that asked in English are now
Japanese drills, such as “Short negative: 食べます”. Applied
`0010_genki_1_japanese_drills.sql` to production D1. It archived the 53 old
cards with their history and added the drills as new cards. The 歯 card now
shows the romaji “ha” and keeps its ID. Production now contains 50 decks,
1,626 cards (1,545 active), and 1,626 progress records. Reviews remain at 381
and answer attempts at 341.

Audio and furigana now ignore any English instruction before a colon. Deployed
92 new recordings for the drill prompts. The frontend Worker is version
`c1270e8f`. The API Worker is version `c881193c`. The production build contains
no local API address.

All six end-to-end tests passed. The typecheck passed. The production backup is
`output/deploy/pre-genki-drills.sql`. The browser check of production needs a
Google sign-in through Cloudflare Access, so it used D1 queries instead.

## Food hygiene collection — 2026-12-07

Deployed `6544e69`. Added the **Food hygiene · 食品衛生責任者** collection for the
Tokyo food hygiene supervisor e-learning course: 11 decks and 257 cards. The
decks cover question words, question stems, and the terms and a 10-question
practice test for each of four study lessons. Applied
`0011_food_hygiene_course.sql` to production D1. Production now contains 61
decks, 1,883 cards (1,802 active), and 1,883 progress records. Reviews remain at
381 and answer attempts at 341.

The practice tests show Japanese with no furigana and use the device voice.
Choice mode keeps option numbers in order. Long prompts use a reading size. New
reading rules cover HACCP, number ranges, the minus sign and 4月1日. Deployed 428
new recordings. The frontend Worker is version `82092172`. The API Worker is
version `610c8442`. The production build contains no local API address.

All six end-to-end tests passed. The typecheck passed. The production backup is
`output/deploy/pre-food-hygiene.sql`. The browser check of production needs a
Google sign-in through Cloudflare Access, so it used D1 queries instead.

## Food hygiene final practice test — 2026-12-07

Deployed `0853eef`. Added **Food hygiene · Final practice test**: the 36
questions of the final-test bank, 9 from each lesson. Added their 36 question
stems to the Reading the question deck, and three terms: the recall classes,
原産地 and 五十音順. Applied `0012_food_hygiene_final_test.sql` to production D1.
The Food hygiene collection now has 12 decks and 332 cards. Production contains
62 decks, 1,958 cards (1,877 active), and 1,958 progress records. Reviews remain
at 381 and answer attempts at 341.

The audio reads O157 as オーいちごーなな. Deployed 78 new recordings. The
frontend Worker is version `64dc113b`. The API Worker is version `b4541b4d`.
The production build contains no local API address.

All six end-to-end tests passed. The typecheck passed. The production backup is
`output/deploy/pre-food-final.sql`.

## Food hygiene test audio — 2026-12-07

Deployed `1bc282f`. The 76 food hygiene practice-test questions now have
recorded audio in both voices: the question, the statements and the four
options. A card can give an `**Audio:**` line with the exact text for speech
synthesis, with kanji allowed. Learners do not see it. Applied
`0013_food_hygiene_test_audio.sql` to production D1. It updated the 76 cards in
place, so their IDs and history stay. Every Japanese prompt in the collection
now has a recording. Counts are unchanged: 62 decks, 1,958 cards, 381 reviews
and 341 answer attempts.

Deployed 152 new recordings. The frontend Worker is version `6ac1309a`. The API
Worker is version `433a6f87`. The production build contains no local API
address.

All six end-to-end tests passed. The typecheck passed. The production backup is
`output/deploy/pre-food-audio.sql`.

## Genki I listening and kanji decks — 2026-12-08

Deployed `77fd91e`. Each Genki I lesson from 8 to 12 now has a Listening deck
and a Kanji deck: 80 listening cards and 243 kanji cards. Listening cards reuse
the grammar sentences and play their cached recordings, with no uploaded media.
Kanji cards give the meaning and readings of each kanji, the reading of each
word, and the word in kanji. A Japanese prompt with kanji and no Reading line
no longer plays audio by itself. Applied `0014_genki_1_listening_kanji.sql` to
production D1. The Genki I collection now has 26 decks and 738 cards.
Production contains 72 decks, 2,281 cards (2,200 active), and 2,281 progress
records. Reviews remain at 381 and answer attempts at 341.

Deployed 188 new recordings. The frontend Worker is version `18cf7dd9`. The API
Worker is version `6bb16b45`. The production build contains no local API
address.

All six end-to-end tests passed. The typecheck passed. The production backup is
`output/deploy/before-0014-genki-listening-kanji.sql`.

## Phone layout polish — 2026-12-09

Deployed `3f926f9`. The change is in the stylesheet only, so only the frontend
Worker changed. On screens up to 1180px the card details open as a bottom sheet
that stays on screen. Suggested lessons put their action on its own row on
phones. Lesson chips with long names keep their count on one line. Card rows
keep one line with an ellipsis. Touch screens get larger targets, a full-width
Show answer button on phones, and no keyboard hints.

The frontend Worker is version `5d6b00b3`. The API Worker and production D1 are
unchanged. The production build contains no local API address.

All six end-to-end tests passed. The typecheck passed.

## Lesson list and Trash rows on phones — 2026-12-09

Deployed `8d486c6`. On a phone, a deck with more than six lessons shows six
chips and a Show all button. A card row without a study button has no empty
last column, so a Trash row gives that space to the prompt. Only the frontend
Worker changed.

The frontend Worker is version `2022711b`. The API Worker and production D1 are
unchanged. The production build contains no local API address.

All six end-to-end tests passed. The typecheck passed.

## Japanese answer audio — 2026-12-09

Deployed `3621ed4`. A card with a Japanese answer has a play button beside the
answer. The answer plays once when it shows. It uses the card's Japanese
recording, or the device's Japanese voice. The setting that pronounces cards
automatically controls it too. The play buttons now show device speech, and a
second press stops it. Only the frontend Worker changed.

The frontend Worker is version `47573b03`. The API Worker and production D1 are
unchanged. The production build contains no local API address.

All six end-to-end tests passed. The typecheck passed. The authenticated
browser check on https://hadima.app/ is still to do, because it needs the
Cloudflare Access sign-in.

## Phone study card and prompt sizes — 2026-12-09

Deployed `a21007f` on top of `3621ed4`. Only the frontend Worker changed.
This release replaces frontend version `47573b03` above and keeps its answer
audio.

On screens up to 860px, a study session hides the app bar, so the ratings
stay in view without a scroll on a 390 × 844 screen. The back button in the
study bar shows the app bar again. The play button keeps its icon only.
The prompt size follows its length in four steps, and phones use smaller
sizes. The Notes and "Correct this assessment" expanders are gone. A rating
above Again after a wrong or partial answer now records the correction.

The frontend Worker is version `964eeb50`. The API Worker and production D1
are unchanged. The production build contains no local API address.

All six end-to-end tests passed on the combined code. The typecheck passed.

## Listening text, Space and Enter keys, play button — 2026-12-09

Deployed `5aa4ee7`. Only the frontend Worker changed.

A listening card now shows its Japanese text beside its audio. The
sound-wave bars are gone. Space plays the prompt in every state. Enter
presses Show answer (Check in Writing mode) on a question, and the
suggested rating, or Good, on an answer. The play button is larger and takes
the theme's primary colour. The focus ring takes the theme's accent colour.

The rose accent has a contrast of 2.3:1 against a white surface, below the
3:1 that WCAG asks for a focus ring.

The frontend Worker is version `e93e5722`. The API Worker and production D1
are unchanged. The production build contains no local API address.

All six end-to-end tests passed. The typecheck passed.

## Audio under the prompt, Japanese phrase breaks, Skip in the toolbar — 2026-12-09

Deployed `8addfdc`. Only the frontend Worker changed.

The prompt audio sits under the prompt on every card. Japanese prompts and
answers break lines between phrases (Chrome and Edge; Safari keeps its own
breaks). Skip moved from under the ratings to the card toolbar, beside the
star.

The frontend Worker is version `da842dff`. The API Worker and production D1
are unchanged. The production build contains no local API address.

All six end-to-end tests passed. The typecheck passed.

## Thicker focus ring — 2026-12-09

Deployed `6359fbd`. The focus ring is 3px wide, from one `--focus-width`
value. Only the frontend Worker changed. The frontend Worker is version
`edee8e80`. The production build contains no local API address.

All six end-to-end tests passed.

## Speeds 0.7× to 1.1×, automatic play for every Japanese prompt — 2026-12-09

Deployed `85ceb77` (frontend version `c0236113`) and `4b11bba` (frontend
version `f69ec0c4`). Only the frontend Worker changed.

The playback speeds are 0.7×, 0.8×, 0.9×, 1× and 1.1×. A saved speed outside
the list becomes the nearest one. Every Japanese prompt now plays by itself,
also the 224 prompts with kanji and no Reading line, such as kanji cards and
food hygiene test questions. Each of them has a cached recording.

The 188 different Japanese answers have no cached recording. They use the
device's Japanese voice.

The production build contains no local API address. All six end-to-end tests
passed before each deploy.

## One collection for each learner — 2026-12-09

Deployed `ee57f03`. The frontend Worker is version `6e800bf4`. Applied
`0015_learner_collections.sql` to production D1, then deployed the API Worker
as version `40196889`. The backup is
`output/deploy/before-0015-learner-collections.sql`.

Every collection table now has a `collection_id`. The owner's collection keeps
id 1. After the migration it still has 72 decks, 2,281 cards, 251 studied
cards, 571 reviews and 529 attempts, the same as the backup. The `learners`
table maps each email to its collection:

- `n6378056@gmail.com`: collection 1, may import.
- `sarahflecher85@gmail.com`: may import. Her first sign-in copies every deck
  of collection 1 with new progress.
- `*` (every other email): its first sign-in copies the Japanese N5 deck. It
  may not import or restore, and it sees a notice to email the owner.

The API accepts any email that Cloudflare Access signs. The owner changed the
Access application to the reusable policy "Hadimar Everyone" (Allow,
Everyone), so any person can sign in.

A dry run on a copy of production gave Sarah 72 decks and 2,200 active cards,
and a new learner 23 decks and 972 cards, all new. All seven end-to-end tests
passed. The authenticated browser check is still to do.

## Chirp recordings for Japanese answers — 2026-12-09

Deployed `7b455ff`. Only the frontend Worker changed: version `bb0a0734`,
with 150 new recordings (75 answers in the Aoede and Charon voices). The
other answers reuse prompt recordings of the same words.

A Japanese answer without its own recording now plays its cached Chirp
recording, and the device voice is only the fallback. Each of the 176
different Japanese answers of collection 1 has a kana reading, from the answer,
its `Answer:` note, or its kana-only prompt. The card list for the generator
came from a read-only D1 query of collection 1.

All seven end-to-end tests passed, with a new step that plays the cached
recording of a kanji answer. The production build contains no local API
address.

## Kanji deck autoplay text — 2026-12-09

Deployed `a96d0ed`. Applied `0016_genki_1_kanji_intro_audio.sql` to production
D1. Only the database changed, so neither Worker was deployed. The backup is
`output/deploy/before-0016-kanji-intro.sql`.

The five Genki I Kanji deck intros said that audio does not play by itself.
Since `4b11bba` every Japanese prompt plays by itself, so the intros now say how
to turn automatic pronunciation off in Settings. No card changed. Production
still has 72 decks and 2,281 cards.

The migration comes from the new `npm run content-migration` script. Each
statement changes only the collections that hold the root deck, so a learner's
copy of Genki I gets the same text. A rehearsal on the backup with a copied
Genki collection updated both collections and left a collection without Genki
unchanged. All seven end-to-end tests passed.

After the push of `afd1507`, both Workers were deployed again from `main`, with
no app code change: frontend version `a116bd76`, API version `21549dd2`. All
migrations to `0016` are applied. The production build contains no local API
address.

## Jev answer checking removed — 2026-12-10

Deployed `8256d2d`. The frontend Worker is version `3200f4ef`. The API Worker is
version `42f1ec67`. Production D1 did not change: no migration was needed. The
backup is `output/deploy/before-jev-removal.sql`.

`b7ea08d` removes the Jev answer evaluator, its `JEV_MODEL` variable, its
`TYPESAFE_API_KEY` binding, the pending answer state, and
`GET /api/answer-attempts/:id`. Multiple choice is checked by the answer key. A
typed answer is self-rated. Stored attempts with old evaluation kinds still
load: all 590 attempts, 631 reviews, 2,281 cards and 2,281 progress records of
the backup parse with the new schemas.

`8256d2d` fixes a random E2E failure: the test took the last choice review in
the export, which orders reviews by random ID. It now takes the newest review by
time. All seven end-to-end tests passed. The signed-in production site loads
the new frontend, syncs 72 decks and 2,281 cards, and returns 404 for the
removed endpoint. The production build contains no local API address.

## Separate answer voice — 2026-12-10

Deployed `d20a95b`. Only the frontend Worker changed: version `9faaba12`. The API
Worker and production D1 are unchanged.

Settings has a card voice and an answer voice. Each is Female (Chirp Aoede) or
Male (Chirp Charon), with its own Test button. Every cached recording exists in
both voices, so no new audio was needed. A browser that saved its preferences
before this change uses its card voice for answers too.

On the local server, a female card voice and a male answer voice played the
Aoede file for the prompt and the Charon file for the answer. All seven
end-to-end tests passed. The signed-in production site loads the new frontend
and shows both voice rows. The production build contains no local API address.

## Chirp recording fixes — 2026-12-11

Deployed `dbe3aa7`. Applied `0017_chirp_recording_fixes.sql` to production D1,
then deployed the frontend Worker as version `db994819` with 94 new recordings.
The API Worker did not change. The backup is
`output/deploy/before-0017-recording-fixes.sql`.

Gemini Transcribe 1 (`gemini-transcribe-1` on Vertex AI, project
`seams-501403`, location `us`) transcribed all 3,604 recordings. The check
compared each transcript with the pronunciation of the card's kanji text. Kana
alone hid wrong word breaks: あにはいしゃになりました was read as 兄歯医者. 56
cards now have an Audio line with the kanji text, or a comma after へ. Each new
text was transcribed back as the intended words in both voices before use.

The migration matched one written again from the fresh backup, apart from the
due times of progress rows that already exist. On the backup it added the 56
Audio lines and kept 2,281 cards and 752 reviews. The signed-in production site
syncs 280 cards with Audio lines and serves the new recordings. All seven
end-to-end tests passed. The production build contains no local API address.

Not fixed: ううん is always transcribed as うん, Charon loses お菓子 in
お祭りでお菓子やおもちゃを買いました, and Aoede's さっくり is heard as ざっくり.
These need a listening check.

## Food hygiene Lessons 3 and 5 — 2026-12-11

Deployed `98959f6`. Applied `0018_food_hygiene_lessons_3_and_5.sql` and
`0019_card_positions.sql` to production D1, then deployed the frontend Worker
as version `ac894425` with 440 new recordings. The API Worker did not change.
The backup is `output/deploy/before-0018-food-lessons.sql`.

The course pages now have 7 lessons. The new Lesson 3 (natural toxins,
chemicals, foreign matter) and Lesson 5 (public health) have terms and practice
tests. The final practice test, now Lesson 7, has 54 questions. The old Lessons
3 and 4 became Lessons 4 and 6 with the same deck and card IDs, so their
progress stays. The Food hygiene decks have 553 cards.

Gemini Transcribe checked the new recordings. 三次予防 was heard as 未然予防
and 米 as 飴, so those two test cards speak kana. 21 terms and stems speak
kanji, because their kana recordings were heard as other words.

The content migration script now writes a card whose file or line changed, as
an import does. Migration 0019 stores the file and line of 595 Genki, Baking
and N5 cards that earlier migrations left behind.

Both migrations matched ones written again from the fresh backup, apart from
times. On the backup with a full learner copy and an N5-only copy, they added
221 cards with progress, kept the old progress and 809 reviews, and left all
four deck sets equal to a fresh import. Production has 2,502 cards with 2,502
progress rows. The signed-in production site syncs the 16 Food hygiene decks
in lesson order and serves the new recordings in both voices. All seven
end-to-end tests passed. The production build contains no local API address.

## Rising tone for Japanese questions — 2026-12-12

Deployed `da88a13`. Deployed the frontend Worker as version `a1f1e3f7` with
114 new recordings. The database and the API Worker did not change.

Chirp read a question that ends in か。 with the falling tone of a statement,
for example 外国に行ったことがありますか。. A reading that ends in a polite
question (すか。, たか。, うか。, んか。) is now synthesized with ？, so the
final か rises. The card text does not change. そうですか。 ("I see"), kanji
reading lists such as か。いえ。, Audio lines and the Food hygiene exam
questions keep their text.

57 Genki and N5 texts have new recordings in both voices. Gemini Transcribe
heard the same words as before in all 114 files. The final か rises in 109 of
the 112 measured files. The 3 でしょうか questions stay flat in every take.
All seven end-to-end tests passed. The production build contains no local API
address. The live site serves the new bundle and the new recordings of this
card in both voices, the same bytes as the repo.

## Deploys with an API token — 2026-12-12

Deployed `cb05107` with the Cloudflare API token "hadima" in the ignored `.env`
file (`CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID`), not with
`wrangler login`. The frontend Worker is version `174e797c` and the API Worker
is version `d74e3273`, with the hadima.app custom domain. Neither changed in
code: the API Worker is the same as `8256d2d`, and the frontend is the same as
`a1f1e3f7`. Production D1 had no migration to apply.

The token needs Workers Scripts: Edit and D1: Edit. Without Workers access,
Wrangler fails with "No access to the specified service", because the `.env`
token replaces the login. The signed-in site syncs 2,502 cards and 76 decks
and plays the new question recordings.

## Lesson 12 audio retakes — 2026-12-12

Deployed `56c8ad7`. Applied migration `0020` to production D1 and deployed the
frontend Worker as version `237b196d` with 4 new recordings. The API Worker did
not change.

Chirp read the kana にさんにちやすんだ as にさん + にちやすんだ, with a pitch
reset at にち. It also gave きっぷをかわなきゃいけません a high き and a flat
いけません. The grammar and listening cards of both sentences now have Audio
lines with kanji for the verb: `きっぷを買わなきゃいけません。` and
`にさんにち休んだほうがいいですよ。`. The new texts give new file names, so
browsers that cached the old files get the new recordings. Of 8 or more takes
for each voice, the kept takes are the closest to the pitch of a Neural2
reference. Gemini Transcribe heard the correct words in all 4 files.

The signed-in site syncs 2,502 cards with the new Audio lines and serves the
4 new recordings with the same bytes as the repo. The production build contains
no local API address. End-to-end tests could not fully pass on this Mac:
headless playback stalls at the audio output, and with a fake output the same
2 tests fail on the clean `HEAD` and with the change.

## Phone study layout — 2026-12-13

Deployed `1394b1f`. Deployed the frontend Worker as version `2eed6de5`. The
database and the API Worker did not change.

On a phone browser, long cards pushed the ratings below the screen. On a
375 × 548 screen, such as an iPhone SE browser, this was true for every card,
and Choice mode also pushed its last choice below the screen. The answer
controls and the ratings now stick to the bottom edge, and the card scrolls
under them. After the answer shows, the page scrolls the least distance that
shows it above the ratings. On phones, the four ratings share one row, except
below 360px. Short choices, such as practice test numbers, share one row.

A sweep of the 2 longest cards of each deck (143 cards), in the three answer
modes at 390 × 664 and 375 × 548, found no card that needs a scroll to answer
or rate, and the answer showed above the ratings on every card. Before the
change, 17 and 143 cards failed. All seven end-to-end tests passed with a fake
audio output, and the phone rating test now uses 375 × 548. The production
build contains no local API address. The live site serves the new bundle, and
at 375 × 548 a revealed card shows its answer and the four ratings in one row.

## Lesson 12 particle は retake — 2026-12-13

Deployed `a21ac72`. Applied migration `0021` to production D1 and deployed the
frontend Worker as version `e090b0cd` with 2 new recordings. The API Worker did
not change.

Chirp read the kana reading きのうはろくじにおきなければいけませんでした with the
particle は as ha, so both voices said きのう + はろくじに. Whisper wrote the old
files as 昨日 + 春 or 晴 + 六時. The grammar and listening cards now have the
Audio line `きのうは六時に起きなければいけませんでした。`. With kanji after は,
both voices say wa. Cut just before the particle, the old files transcribe as
ハロ9時 and ハロクジに, and the new takes as は6時に. Of 3 takes for each voice,
the kept takes are the closest to the pitch of a Neural2 reference.

The signed-in site syncs 2,502 cards with the new Audio line on both cards and
serves the 2 new recordings with the same bytes as the repo. The production
build contains no local API address. The change is content only, so the
end-to-end tests did not run.

## Silent short-text recordings — 2026-12-14

Deployed `276ad43`. Applied migration `0022` to production D1 and deployed the
frontend Worker as version `2260f3f8` with 22 new recordings. The API Worker did
not change.

Chirp sometimes returns about 0.3 s of near silence for a very short text. A
scan of all 4,260 recordings found 14 silent files that cards use, such as the
Aoede file of いん。 for 員 and 院, the vowel cards い, う, え and お, and いる.
19 cards in Genki I, N5 and Baking now have Audio lines with new texts, so
browsers that cached the silent files get the new recordings. Each kept take
has sound in both voices. For the vowel cards, the kept takes have the first
two formants of the vowel. The two ううん cards share ううん、, with a take in two
parts. The particle cards は, を and へ now give their sounds in Audio lines, and
the special rules for them left the code. The generator now asks again for a
take under 0.4 s and lists saved files that are silent.

The signed-in site syncs 2,502 cards with the 19 Audio lines and serves all 38
of their recordings with sound. The production build contains no local API
address. Typecheck and all 7 end-to-end tests passed, with a fake audio output.

## Genki I Lessons 5 to 7 — 2026-12-14

Deployed `38ffeee`. Applied migration `0023` to production D1 and deployed the
frontend Worker as version `598ba5b0` with 422 new recordings. The API Worker did
not change.

Lessons 5, 6 and 7 add 15 decks and 439 cards: two word decks, grammar,
listening and kanji for each lesson, from the vocabulary, grammar points and
kanji of the 3rd edition. The example sentences are new. The Genki deck files
now have lesson-number names, such as `08-1-words-1.md`, so the 40 decks sort
from Lesson 5 to Lesson 12. Their cards kept their IDs, progress and reviews.
The content migration tool lifts the import request limits, because the Genki
folder has 1,177 cards.

A Whisper scan of the 418 new recordings flagged 65, mostly kanji reading lists
that the recognizer wrote as kanji. Eight takes, such as め and たって, were
replaced with fresh takes that the recognizer heard correctly. The release also
carries two fixes from a scan of recordings with は: the 歯 cards, where Chirp
said the particle wa, get ハ。, and the Baking financier sentence gets 薄力粉 in
kanji, because Chirp read とはくりきこ as とわ + くりきこ.

The signed-in site syncs 2,941 cards in 40 Genki decks, with the new Audio
lines. Sixteen sampled new recordings load with the same size as the repo. The
Today page keeps the earlier progress, such as 27 of 29 learned in Lesson 9
Grammar. The production build contains no local API address. Typecheck and all
7 end-to-end tests passed, with a fake audio output.

## Genki I Useful Expressions — 2026-12-14

Deployed `47f92e3`. Applied migration `0024` to production D1 and deployed the
frontend Worker as version `cf631240` with 308 new recordings. The API Worker did
not change.

Lessons 6 to 12 each get a deck for the Useful Expressions page of the 3rd
edition: directions, parts of the body, at the supermarket, colors, at the
station, in Japanese class, and health and illness. 7 decks and 194 cards.
Lesson 5 has no such page. Words that the lesson word decks already have are
left out. The migration only adds decks and cards and updates the root deck
table, so the 1,177 earlier Genki cards did not change.

No new recording is silent. A Whisper scan flagged some of them, and 10 takes,
such as ベージュ and にんじん, were replaced with fresh takes that the recognizer
heard correctly. The local app resolves all 388 prompt recordings of the new
cards. The signed-in site syncs 3,135 cards in 47 Genki decks, and the 118 new
recordings sampled from Audio lines and kana prompts load with sound.

## Pokémon 1997 casual Japanese — 2026-12-15

Deployed `88863ac`. Applied migration `0025` to production D1 and deployed the
frontend Worker as version `79b68dc7` with 435 new recordings. The API Worker did
not change.

A new root deck, Pokémon 1997 · Casual Japanese, has one deck for each of
episodes 7 to 15 of the 1997 anime and a deck of short reactions: 11 decks and
168 cards. The migration script now adds a new root deck to every collection
that has decks; production has one.

Cards use three new lines. Words splits the prompt into chunks with English
meanings, Usage explains the casual pattern, and Voice fixes the Chirp voice for
a male or female speaker. After the answer, each chunk is a button in one of
five theme colours that plays only that chunk, and a round red button plays the
whole line.

No new recording is silent. A Whisper scan flagged some lines and chunks. Fresh
takes replaced the weak ones, and kana Audio texts fix chunks that Chirp reads
wrongly alone, such as 元 (もと) and 何よ (なによ！). The E2E suite passed (7
tests). The signed-in site syncs 3,303 cards, and all 508 Pokémon recordings (168
lines and 340 chunks) load with sound.

## Pokémon 1997 all 82 episodes — 2026-12-15

Deployed `0c979e2`. Applied migration `0026` to production D1 and deployed the
frontend Worker as version `cdec534f` with 3,214 new recordings. The API Worker
did not change.

The Pokémon 1997 root deck now has one deck for each of the 82 episodes and the
short reactions deck: 84 decks and 1,139 cards. The migration adds 73 episode
decks and 971 cards, adds 4 cards to episode 14, and moves the reactions deck to
the end. No earlier card changed, so progress on episodes 7 to 15 stays.

Each new line is a caption from its episode transcript. A check script tested
that the chunks join to the line, the readings match, and no line repeats. A
Whisper scan flagged some recordings. Fresh takes replaced 126 of them, and kana
Audio texts fix kanji that Chirp misreads, such as 雪山 (ゆきやま) and 銀河一
(ぎんがいち). The titles of episodes 79 and 80 are not confirmed by a transcript
preview. The signed-in site syncs 4,274 cards, and all 4,297 Pokémon recordings
(lines and chunks) load with sound.

## Favicon — 2026-12-18

Deployed `b003d61`. Deployed the frontend Worker as version `97abf015` with 4 new
files: `favicon.ico` (16, 32 and 48 px), `icon-192.png` and
`apple-touch-icon.png`, linked from `index.html`. No migration; the API Worker did
not change. Before this, the site had no favicon, so Chrome kept the Google icon
of the Cloudflare Access sign-in page on the tab. The first deploy attempt failed
at the asset upload with Cloudflare error 10013; the second attempt worked. The
local dev server serves all three icons with the correct content types. The live
site was not checked from the browser pane, because the pane is not signed in to
Cloudflare Access.

## Particle は in two recordings — 2026-12-20

Deployed `670bc7d`. Deployed the frontend Worker as version `ce5913a0` with 4 new
recordings, then applied migration `0027` to production D1. The API Worker did not
change. The frontend went first, so that each recording existed before a card
asked for it.

Chirp read the kana あねはとしょかん as "ane ha", and ふくろはいりますか as ふくろ +
はいりますか. Three cards now have an Audio line with kanji after は: 姉は図書館に
本を返しに行きました。 in the Genki I Lesson 7 grammar and listening decks, and
ふくろ は いりますか。 in the N5 survival dialogues. A Whisper scan of 879 recordings
with は or へ found no other clear fault, but Whisper can correct a weak one from
context.

Production has content revision 37, and the numbers of cards (4,274), decks (182)
and progress rows (4,274) did not change. The live site was not checked from the
browser pane, because the pane is not signed in to Cloudflare Access.

## Genki I kanji words and card sweep — 2026-12-21

Deployed `c46d6ad`. Deployed the frontend Worker as version `fe4c105f` with 65 new
recordings, then applied migration `0028` to production D1. The API Worker did not
change. The frontend went first, so that each recording existed before a card
asked for it.

Genki I Lessons 10 to 12 got 40 "Read the word" cards from the Kanji Practice
exercises. 59 weak cards were archived: exact repeats, kanji spellings of words
that other cards cover, colour nouns and loanwords, classroom talk, station
phrases, rare medical words and jobs, and names in kanji. Their progress and
review history stay.

The learner studied after the first backup, so a new export
(`output/deploy/backup28b.sql`, ignored) was taken, and migration `0028` was tested
on it before the deploy. Production now has content revision 38, sync revision
4708, 4,314 cards and 4,314 progress rows. Genki I has 1,352 active and 112
archived cards. All 2,054 reviews stay, and no card outside Genki I changed.

The first build had the local API address, because `.env` was loaded into the
shell for the token. That build was not deployed. The deployed build uses
`VITE_API_URL=/`, and its JS has no `127.0.0.1:8787`. The live site was not checked
from the browser pane, because the pane is not signed in to Cloudflare Access.

## Card notes under the answer and statement English — 2026-12-22

Deployed `e77193f`. Deployed the frontend Worker as version `54e7ccd3`, then
applied migration `0029` to production D1. The API Worker did not change.

The answer view lost its Notes section in `a21007f` (9 December), so a test
question showed only the option number, and a "Read the word" card showed only
the reading. The notes now show below the answer without a tap. On a phone the
card scrolls and the rating buttons stay in view. All 7 end-to-end tests passed.

The 6 food hygiene combination questions got the English of their a–d statements.
A check before this change found that production had all 16 food hygiene decks
and 553 cards, and that all 114 questions matched the lesson pages in
`/Users/pta/Downloads/kiji-business/food-hygiene-course`.

Migration `0029` was tested on a new export (`output/deploy/backup29.sql`,
ignored). Production now has content revision 39, sync revision 4941, 4,314 cards
and 4,314 progress rows. All 2,170 reviews stay. The live site was not checked
from the browser pane, because the pane is not signed in to Cloudflare Access.

## Audio review of all cards — 2026-12-22

Deployed `72d6aa8`. Deployed the frontend Worker as version `40272f38` with 250
new or changed recordings, then applied migration `0030` to production D1. The
API Worker did not change.

Whisper transcribed all 8,427 recordings of the 4,174 active cards. Each result
was compared with the text of its card, and each file was measured for volume
and pauses. A doubtful recording got 3 new takes, and a take replaced it only if
Whisper heard the take correctly and it had no pause or volume fault.

- 181 recordings got a better take of the same text, and 33 got a volume
  correction. Each of these 214 files has a revision in
  `src/domain/audio-revisions.ts`, so its address has `?v=2` and a browser that
  cached the old file loads the new one.
- 13 cards got an Audio line with kanji, because the kana text broke a word
  (衛生, 該当, 嘔吐物, 切符売り場).
- 8 Pokémon lines now write a wrongly read kanji in kana: 海, 逃さない, シビレ草,
  風流, 何 (two lines), メシ代 and 頼む.
- The 書道 card has an "Answer audio" line, because its kana answer had no
  recording and Chirp reads しょどう as 初動.

Not fixed: fragments that Chirp cannot say alone (んです, って, ってば), ううん
that sounds like うん in some takes, and 9 pauses at phrase boundaries. Whisper
does not judge pitch accent, and it is not reliable for words of one or two kana.

Migration `0030` was tested on a new export (`output/deploy/backup30.sql`,
ignored). Production has content revision 42, sync revision 4944, 4,314 cards
and 4,314 progress rows, and all 2,170 reviews stay. All 7 end-to-end tests
passed, and in the local app all 8,427 recording addresses loaded as audio. The
live site was not checked from the browser pane, because the pane is not signed
in to Cloudflare Access.

## Spoken fragments and ううん — 2026-12-22

Deployed `9958ddc`. Deployed the frontend Worker as version `c755d4a9`, then
applied migration `0031` to production D1. The API Worker did not change.

- A fragment that starts with っ has no sound alone. 15 Pokémon word chunks
  (って, ってば, っけ, ってんだよ and んじゃない) now play with the chunk before them.
  The N5 cards って and んです play これってなに？ and どうしたんですか？.
- Chirp says ううん ("no") with the rise and fall of うん ("yes"). 7 recordings with
  ううん, and 2 with んなわけ, now come from `gemini-2.5-pro-tts` with the same voices.
  The ううん takes have a measured fall and rise of more than 4 semitones. These 9
  files kept their names and got a new revision.

Migration `0031` was tested on a new export (`output/deploy/backup31.sql`,
ignored). It changed the audio text of 17 cards. Production has content revision
44, sync revision 4946, 4,314 cards and 4,314 progress rows, and all 2,170 reviews
stay. All 7 end-to-end tests passed, and no recording is missing. The live site
was not checked, because the browser pane is not signed in to Cloudflare Access.

## Direct translations — 2026-12-23

Deployed `746c30c`. Deployed the frontend Worker as version `f55e910f`, then the
API Worker as version `ed8a0f99`, then applied migration `0032` to production D1.
The API Worker had to change before the data, because it checks multiple-choice
answers with `answerContent`, which must know the new Direct line.

- 527 sentence cards of Genki I and N5 have a `**Direct:**` line: English that
  keeps the Japanese grammar. It leads an English answer and follows a Japanese one.
- Typed answers and choices still use the usual English.
- The food hygiene and baking cards have no Direct lines yet.

Migration `0032` was tested on a new export (`output/deploy/backup32.sql`,
ignored). It added only the Direct lines, and changed no front and no review.
Production has content revision 46, sync revision 4977, 4,314 cards and 4,314
progress rows, and all 2,184 reviews stay. All 7 end-to-end tests passed. The live
site was not checked, because the browser pane is not signed in to Cloudflare Access.

## Genki word parts and the new-version notice — 2026-12-23

Deployed `76c34c4`. Deployed the frontend Worker as version `47ee072a`, then
applied migration `0033` to production D1. The API Worker did not change.

- 364 Genki sentence cards have a `**Words:**` line: each Japanese part with its
  direct English in the same colour. On a card with a Japanese answer, the parts
  split the answer, and the play button plays the answer.
- 986 new recordings, one for each part in both voices. Whisper matched 965 to the
  text. Short parts use kanji where kana gives the pitch of another word (撮りに, 髪が).
  入っては, はしで, 弾いている and のを play with a word beside them.
- An open window now checks for a new build at most once a minute and offers a
  reload. Before this, a window that stayed open got new cards but kept old code,
  and showed the raw Direct label after migration `0032`.

Migration `0033` was tested on a new export (`output/deploy/backup33.sql`,
ignored). It added only the Words lines, and changed no front and no review.
Production has content revision 47, sync revision 4994, 4,314 cards and 4,314
progress rows, and all 2,195 reviews stay. All 8 end-to-end tests passed. The live
site was not checked, because the browser pane is not signed in to Cloudflare Access.

## N5 word parts — 2026-12-23

Deployed `8438816`. Deployed the frontend Worker as version `50b3ddfb`, then
applied migration `0034` to production D1. The API Worker did not change.

- 179 N5 sentence cards have a `**Words:**` line, with the same rules as the Genki
  cards. The parts show kana, and the audio text uses kanji where that gives the
  correct pitch. Short replies such as はい and うん have no parts.
- 307 new recordings, one for each part in both voices. Whisper matched 300 to the
  text. Chirp gives silence for え alone, so 〜は and 〜へ are read なになには and
  なになにへ.

Migration `0034` was tested on a new export (`output/deploy/backup34.sql`,
ignored). It added only the Words lines, and changed no front and no review.
Production has content revision 48, sync revision 4995, 4,314 cards and 4,314
progress rows, and all 2,195 reviews stay. All 8 end-to-end tests passed. The live
site was not checked, because the browser pane is not signed in to Cloudflare Access.

## Phrase parts and choices on every card — 2026-12-23

Deployed `306657e`. Deployed the API Worker as version `1309653c` first, then the
frontend Worker as version `4d2a7b39`, then applied migration `0035` to production D1.
The old API refused choices that contain "!", so the API had to go first.

- 103 Genki and N5 phrase cards of two or more words (本当ですか, 背が高い) have a
  `**Words:**` line, and a `**Direct:**` line where the direct English differs from the
  usual English. Kanji decks and patterns with 〜 have no parts.
- 203 new recordings, one for each part in both voices. Weak short parts have a "。"
  after them (せん。, 吸う。).
- All 4,174 active cards now have four choices. Before this, 623 cards had none,
  because their answer contained "!". Answers that differ only in end marks count as one.
- The API no longer checks a choice against its own list of options. An open window
  with older content or code can therefore still save its answer.

Migration `0035` was tested on a new export (`output/deploy/backup35.sql`,
ignored). It changed only the answers of the 103 cards, and changed no front and no
review. Production has content revision 50, sync revision 5,021, 4,314 cards and 4,314
progress rows, and all 2,208 reviews stay. All 8 end-to-end tests passed. The live
site was not checked, because the browser pane is not signed in to Cloudflare Access.

## Short words with their full last vowel — 2026-12-23

Deployed `9eb8202`. Deployed the frontend Worker as version `b707aec7`, then
applied migration `0036` to production D1. The API Worker did not change.

- 返す sounded like "kais" in both voices: Chirp drops the last vowel of many short
  kana words. The audio text is now the kanji, which gives the full vowel. The same
  fault is fixed on 消す, 貸す, 持つ, 椅子, 箸, 足, 地下鉄 and other words.
- 帰る had the flat pitch of 変える, because both are かえる in kana. It now falls.
- 47 new or replaced recordings for 27 words. A measurement finds a clear last vowel
  in each. The pitch of other kana words with a homophone is not checked.

Migration `0036` was tested on a new export (`output/deploy/backup36.sql`,
ignored). It changed only the audio text of 32 cards, and changed no front and no
review. Production has content revision 53, sync revision 5,196, 4,314 cards and 4,314
progress rows, and all 2,294 reviews stay. All 8 end-to-end tests passed. The live
site was not checked, because the browser pane is not signed in to Cloudflare Access.

## Short kana words with the right pitch — 2026-12-23

Deployed `2bfe342`. Deployed the frontend Worker as version `7a83cf9f`, then
applied migration `0037` to production D1. The API Worker did not change.

- Chirp gave many short kana words the pitch of another word: よる (夜) had the flat
  pitch of 寄る. `src/domain/spoken-words.ts` now gives the kanji that it reads for 231
  words, on cards and in sentence parts. The learner does not see this text.
- Six cards have an own audio text, because two words share their kana (飼う, 切る, 肩,
  花, 篩, 来た).
- Chirp reads 中, 上, 八, 男, 市場 and 眉毛 as another word, so these stay in kana.
- 444 new and 59 replaced recordings. Of 1,413 measured recordings of single words,
  265 had a wrong or doubtful pitch before, and 20 have one now. The clearest are
  東口, 南口, 市場, バナナ, レストラン and べたべた. No new takes were made for 43 doubtful
  sentence parts; the table fixes some of them.

Migration `0037` was tested on a new export (`output/deploy/backup37.sql`,
ignored). It changed only the audio text of 6 cards, and changed no front and no
review. Production has content revision 56, sync revision 5,199, 4,314 cards and 4,314
progress rows, and all 2,294 reviews stay. All 8 end-to-end tests passed. The live
site was not checked, because the browser pane is not signed in to Cloudflare Access.

## Genki I Lessons 11 and 12 complete — 2026-12-24

Deployed `4e2ad02`. Deployed the frontend Worker as version `ce5135c3`, then
applied migration `0038` to production D1. The API Worker did not change.

- Every word, phrase, kanji word and grammar form of the exercise pages of Lessons 11
  and 12 now has a card: 178 new cards, and 16 cards that the sweep of `c46d6ad` had
  archived. New forms include 〜たくなかった, なきゃいけない and 〜でしょう.
- Left out: the city names 川口市 and 神戸市, a second card for a word of an earlier
  Genki lesson, and a copy of each exercise sentence. Rare kanji words come last.
- 627 new recordings. Chirp reads 七時 as ななじ, 畑 as はた and 子牛 as こぎゅう, so
  these stay in kana. 30 more words are read from their kanji.
- Furigana cannot be selected, so a copy of 短い holds only the main text.

Migration `0038` was tested on a new export (`output/deploy/backup38.sql`,
ignored). It changed one present answer (俳優 is now "Actor") and no review.
Production has content revision 57, sync revision 5,343, 4,492 cards (4,368 active)
and 4,492 progress rows, and all 2,365 reviews stay. All 8 end-to-end tests passed.
The live site was not checked, because the browser pane is not signed in to
Cloudflare Access.

## Rare words and words about customs — 2026-12-24

Applied migration `0039` to production D1 (`e9571b0`). No Worker was deployed,
because no app file changed.

- 59 Genki I cards are archived: 57 of Lessons 11 and 12, 歌舞伎 and 書道. They are
  words about customs, rare kanji words and textbook terms. 労働 stays, because
  the food hygiene test uses 労働衛生.
- `AGENTS.md` (`774a014`) holds the rules: which cards to add, how the answer of
  a sentence looks, and how to make and remove cards. `CLAUDE.md` points to it.

Migration `0039` was tested on a new export (`output/deploy/backup39.sql`,
ignored). Production has content revision 58, sync revision 5,344, 4,492 cards
(4,309 active) and 4,492 progress rows, and all 2,365 reviews stay. All 8
end-to-end tests passed.

## Phone layout — 2026-12-24

Deployed `2931c57`. Deployed the frontend Worker as version `70dd1b65`. The API
Worker and production D1 did not change.

- On a phone, a question and all its answer choices fit the screen without a scroll.
  The study bar has one row, and the format buttons show icons.
- On a phone on its side, the answer choices are in two columns. A long food hygiene
  question can still scroll there, but its choices stay in view.
- An end-to-end test checks this at 390×664 and 375×548.

All 8 end-to-end tests passed. The layout was measured in Chromium and WebKit, not on
a real phone. The live site was not checked, because the browser pane is not signed in
to Cloudflare Access.

## Bakery cafe deck group — 2026-12-24

Deployed `b6536a7`. Deployed the frontend Worker as version `daaa86b3` with 554 new
recordings, then applied migration `0040` to production D1. The API Worker did not
change.

- `decks/bakery-cafe/` has 120 cards in 10 lessons: greetings, products, orders,
  slices and counters, the register, product questions, shifts, colleagues, the
  kitchen, and allergies.
- Words that the baking and food hygiene decks have are left out. おはようございます
  is also an N5 card, and has here its meaning at the start of a shift.
- Some audio texts are different from the card, because Chirp read the kanji wrong:
  何時ごろ as いつごろ, 全粒粉 as ぜんりゅうこ, and 番号札 as ばんごうさつ.

Migration `0040` was tested on a new export (`output/deploy/backup40.sql`,
ignored). Production has content revision 59, sync revision 5,345, 4,612 cards
(4,429 active) and 4,612 progress rows, and all 2,365 reviews stay. All 8
end-to-end tests passed. Speech recognition and pitch checks passed for the
recordings, but no person has listened to them. The live site was not checked,
because the browser pane is not signed in to Cloudflare Access.

## Coloured parts for baking and food hygiene sentences — 2026-12-24

Deployed `5ec5dba`. Deployed the frontend Worker as version `bd4fe7b0` with 679 new
recordings, then applied migrations `0041` and `0042` to production D1. The API
Worker did not change.

- 64 baking sentences and 113 food hygiene question sentences now show their parts in
  colours, and a direct translation that keeps the Japanese grammar.
- The 114 practice test questions have no parts. Their answer is a number, and a
  direct translation would take its place.
- 13 baking phrases without a full sentence, such as なめらかになるまで, have no parts yet.
- Chirp read 天板に, 三角形に, 三角形の and 調理場の with a different reading from the card, so
  these parts are read from kana.
- One statement of `0042` has 92,485 bytes, and D1 allows 100,000. Split
  `02-reading-the-question.md` before a larger edit of that deck.

Both migrations were tested on a new export (`output/deploy/backup41.sql`,
ignored). They changed only the answers of the 177 cards and the line numbers of 14
cards. Production has content revision 61, sync revision 5,347, 4,612 cards (4,429
active) and 4,612 progress rows, and all 2,365 reviews stay. A later export is
identical to the tested copy. All 8 end-to-end tests passed. Speech recognition
checked the recordings, but no person has listened to them. The live site was not
checked, because the browser pane is not signed in to Cloudflare Access.

## Coloured parts for baking phrases — 2026-12-25

Deployed `69d51b7`. Deployed the frontend Worker as version `696a9602` with 30 new
recordings, then applied migration `0043` to production D1. The API Worker did not
change.

- 13 baking phrases without a full sentence, such as なめらかになるまで and 生地を休ませる, now
  show their parts in colours. They are on 14 cards, because さっくり混ぜる has two.
- 12 of the cards also have a direct translation. ダマがなくなるまで and 均一な厚さ have none,
  because it would be the same as the usual English.

Migration `0043` was tested on a new export (`output/deploy/backup43.sql`,
ignored). It changed only the answers of the 14 cards and the line numbers of 50
cards. Production has content revision 62, sync revision 5,348, 4,612 cards (4,429
active) and 4,612 progress rows, and all 2,365 reviews stay. A later export is
identical to the tested copy. All 8 end-to-end tests passed. Speech recognition and
pitch checks passed for the 30 recordings, but no person has listened to them. The
live site was not checked, because the browser pane is not signed in to Cloudflare
Access.

## Repeated baking cards — 2026-12-25

Applied migration `0044` to production D1 (`c0d09ba`). No Worker was deployed,
because no app file and no recording changed.

- 12 baking words and phrases, such as 混ぜる and ゴムベラ, were on two cards each. The
  second card is archived. The card with more reviews stays, and it now has the notes
  of the other card. For 生地, the card with both meanings (batter and dough) stays.

Migration `0044` was tested on a new export (`output/deploy/backup44.sql`,
ignored). Production has content revision 63, sync revision 5,349, 4,612 cards
(4,417 active) and 4,612 progress rows, and all 2,365 reviews stay. A later export is
identical to the tested copy. All 8 end-to-end tests passed.

## Repeated N5 words — 2026-12-25

Applied migration `0045` to production D1 (`8087703`). No Worker was deployed,
because no app file and no recording changed.

- 44 single N5 words, such as ここ, うえ and あした, had a second card with the same
  meaning. That card is archived. The card with more reviews stays, or the first card
  if neither has a review.
- Repeats of common, useful phrases stay, such as すみません, おねがいします and
  カードでおねがいします. Words with two meanings stay too, such as はな (nose, flower).
- `AGENTS.md` has this rule now.

Migration `0045` was tested on a new export (`output/deploy/backup45.sql`,
ignored). Production has content revision 64, sync revision 5,350, 4,612 cards
(4,373 active) and 4,612 progress rows, and all 2,365 reviews stay. A later export is
identical to the tested copy. All 8 end-to-end tests passed.

## Sentence audio and new ことがある cards — 2026-12-27

Deployed the frontend Worker (`9e1f618`, version `8bf480b8`), and applied migrations
`0046`, `0047` and `0048` to production D1. The API Worker did not change.

- カメラを持っていくと言っていました。 had a long pause and a wrong pitch, because the
  voice read it from kana. This sentence and 80 more Genki and baking sentences have new
  recordings that read the kanji. The README has the rule for new sentences.
- Genki Lesson 11 has 12 new cards with 〜ことがある. Six build a sentence of the
  workbook. Two are the short answers, and four are about work in a cafe.

The migrations were tested on a new export (`output/deploy/backup47.sql`, ignored).
Production has content revision 67, sync revision 5,850, 4,624 cards (4,385 active)
and 4,624 progress rows, and all 2,613 reviews stay. A later export is identical to the
tested copy. All 8 end-to-end tests passed, with the Playwright browser build 1247,
because build 1248 is not installed. Speech recognition and pitch checks passed for the
228 recordings, but no person has listened to them. The 93 food hygiene sentences that
are read from kana were not compared. The live site was not checked, because the
browser pane is not signed in to Cloudflare Access.

## Home Screen icon — 2026-12-28

Deployed the frontend Worker (`cb0e931`, version `c8047e66`). The API Worker and the
database did not change.

- An iPhone shortcut to the app showed a grey “H”. iOS asks for the icon file without
  the sign-in cookie, so Cloudflare Access answered with its login page. The build now
  puts the icon inside `index.html`.
- iOS suggests the name “Hadimar” for the shortcut.
- A shortcut that exists keeps its old icon. Remove it and add it again from Safari.

On an iPhone simulator (iOS 26.2) behind a stand-in sign-in page, the old page gave the
“H” and the new page gave the icon. All 8 end-to-end tests passed, with the Playwright
browser build 1247. The live site was not checked, because the browser pane is not
signed in to Cloudflare Access.

## 15 Lesson 11 sentences — 2026-12-29

Deployed the frontend Worker (`11c0315`, version `466ce5d3`), and applied migration
`0049` to production D1. The API Worker did not change.

- Genki Lesson 11 has 15 new sentence cards: seven with 〜たい, three with 〜たり, four
  with や and one with 〜て. Four of them ask the learner to build the sentence.
- The parts 何が and サラダを have their own audio text (何が、 and サラダを。), because
  the voices gave them a wrong pitch without the end mark.

The migration was tested on a new export (`output/deploy/backup49.sql`, ignored).
Production has content revision 68, sync revision 6,446, 4,639 cards (4,400 active) and
4,639 progress rows, and all 2,911 reviews stay. A later export is identical to the
tested copy. All 8 end-to-end tests passed, with the Playwright browser build 1247.
Speech recognition and pitch checks were made on the 111 recordings, but no person has
listened to them. The male recording of 何が can still be too high on に. The live site
was not checked, because the browser pane is not signed in to Cloudflare Access.

## 21 Lesson 12 sentences — 2026-12-30

Deployed the frontend Worker (`99c330d`, version `094bd37a`), and applied migration
`0050` to production D1. The API Worker did not change.

- Genki Lesson 12 has 21 new sentence cards: seven with 〜んです, four with 〜すぎる,
  three with 〜ほうがいいです, four with 〜ので and three with 〜なければいけません. Eight
  of them ask the learner to change a sentence.
- The part 忙しかったので、 is read from kana (いそがしかったので、), because the voices
  said the kanji unclearly. The part あったんです。 is read from 有ったんです。, which
  gives the correct pitch.

The migration was tested on a new export (`output/deploy/backup50.sql`, ignored).
Production has content revision 69, sync revision 6,643, 4,660 cards (4,421 active) and
4,660 progress rows, and all 3,009 reviews stay. A later export is identical to the
tested copy. All 8 end-to-end tests passed, with the Playwright browser build 1247.
Speech recognition and pitch checks were made on the 110 recordings, but no person has
listened to them. The male recording of ないんです。 can be too high on い. The live site
was not checked, because the browser pane is not signed in to Cloudflare Access.

## 16 useful expressions — 2026-12-30

Deployed the frontend Worker (`1e91b3d`, version `6003d1e2`), and applied migration
`0051` to production D1. The API Worker did not change.

- Lessons 1, 2 and 4 of Genki I have a new deck each, with 14 cards from their Useful
  Expressions pages. They hold only the useful words that the N5 decks do not have.
- 学割が使えますか。 and 二番線です。 of Lesson 10 are active again, with their old
  history.
- The card counts in `00-genki-1.md` are correct again.
- 再来週 and 再来年 are read from kanji, because the kana gave a worse pitch.

The migration was tested on a new export (`output/deploy/backup51.sql`, ignored).
Production has content revision 70, sync revision 6,644, 196 decks, 4,674 cards (4,437
active) and 4,674 progress rows, and all 3,009 reviews stay. A later export is identical
to the tested copy. All 8 end-to-end tests passed, with the Playwright browser build
1247 and a longer time limit, because other work kept the computer busy. Speech
recognition and pitch checks were made on the 41 recordings, but no person has listened
to them. The live site was not checked, because the browser pane is not signed in to
Cloudflare Access.

## Grammar page and five Lesson 12 sentences — 2026-12-31

Deployed the frontend Worker (`1473348`, version `8fd6a967`), and applied migration
`0052` to production D1. The API Worker did not change.

- The app shows the grammar points of a lesson, with tables, example sentences and
  audio. The Grammar button of a deck or of the Continue card opens the page. The
  category of a card opens the page at its own point.
- The grammar decks of Genki Lessons 5 to 12 have a title for each point. The text of
  Lesson 12 is new, and it explains ので, なので and んで in detail.
- Genki Lesson 12 has five new sentence cards: two with 〜すぎる and three with 〜ので.

The migration was tested on a new export (`output/deploy/backup52.sql`, ignored).
Production has content revision 71, sync revision 6,711, 196 decks, 4,679 cards (4,442
active) and 4,679 progress rows, and all 3,042 reviews stay. A later export is identical
to the tested copy. All 9 end-to-end tests passed. Speech recognition and pitch checks
were made on the 39 recordings, but no person has listened to them. The live site was
not checked, because the browser pane is not signed in to Cloudflare Access.

## Sign-in message and device voice — 2026-12-31

Deployed the frontend Worker (`35b81d6`, version `d61e9ce9`). There was no migration, and
the API Worker did not change.

- If the sign-in expires, the app shows a message with a **Sign in** button. Before, it
  continued without a message and read the cards with the device voice.
- The device voice reads only a text that has no recording. If the app cannot reach the
  server, it shows a message.
- A missing file under `/audio/` returns 404 and is not cached. Before, the server sent
  the app page with a cache time of one year.
- Messages show at the top during a study session, so they do not cover the ratings.

All 10 end-to-end tests passed. After a last change to the style of the close button, the
two tests with messages passed again. `https://hadima.app/` redirects to the sign-in page
as expected. The live app and the new 404 response were not checked there, because the
browser pane is not signed in to Cloudflare Access.

## Lesson pages — 2027-01-01

Deployed the frontend Worker (`93bd7c0`, version `fb4ba937`). There was no migration, and
the API Worker did not change.

- The app has a **Lessons** page at `/lessons`. It lists the seven study pages of the Tokyo
  food hygiene supervisor course. Each page is a static file under
  `/lessons/food-hygiene/`, with links to the other lessons and back to the app.
- The answers of a lesson page stay in the browser. They do not sync.
- An address under `/lessons/` with no page opens the list.

All 11 end-to-end tests passed, with the installed Playwright browser build 1259.
`https://hadima.app/lessons` and the lesson addresses redirect to the sign-in page as
expected. The live pages were not checked there, because the browser pane is not signed in
to Cloudflare Access.

## Basic health words only — 2027-01-01

Deployed the frontend Worker (`60d09c7`, version `518d9954`), and applied migrations
`0053` and `0054` to production D1. The API Worker did not change.

- Genki I has 26 fewer medical cards: types of doctors, treatments, clinic phrases, rare
  symptoms and two cards for a broken leg. They are archived.
- Genki Lesson 12 has two new cards: a headache and a sore throat.
- Migration `0053` archived 32 cards, and `0054` brought back six basic phrases, such as
  気分が悪いです, やけどをしました and けがをしました.
- AGENTS.md has the rule: keep the medical words that a child of 5 or 6 years knows.

Each migration was tested on a new export (`output/deploy/backup53.sql` and
`output/deploy/backup54.sql`, ignored). Production has content revision 73, sync revision
7,716, 196 decks, 4,681 cards (4,418 active) and 4,681 progress rows, and all 3,548
reviews stay. Later exports are identical to the tested copies. All 11 end-to-end tests
passed. Speech recognition and pitch checks were made on the two new recordings, but no
person has listened to them. The live site was not checked, because the browser pane is
not signed in to Cloudflare Access.

## Specific Genki words removed — 2027-01-01

Applied migrations `0055` (`a48e448`) and `0056` (`cb833fd`) to production D1. No Worker
changed.

- `0055` archived two symptoms: the bad tooth and the itchy back.
- `0056` archived 45 cards of Genki I: jobs of famous people and specialists, story words,
  rare colours and rare kanji words, such as 大統領, 女優, 昔々, 銀色 and 発明.
- AGENTS.md has the rules for these words.

Each migration was tested on an export of the live data (`output/deploy/backup55.sql` and
`output/deploy/backup56.sql`, ignored). Production has content revision 75, sync revision
7,726, 4,681 cards (4,371 active), and all 3,551 reviews stay. The export after `0056` is
identical to the tested copy. All 11 end-to-end tests passed before each migration, and
each active Genki card has four answer choices.

## Speak mode — 2027-01-02

Deployed the frontend Worker (`26e2f48`, version `bb5ade88`), applied migrations `0057` and
`0058` to production D1, and then deployed the API Worker (`26e2f48`, version `4b766f6a`).
The API Worker reads the new `speaking` table, so it must come after `0057`.

- **Speak** on Today starts a session of up to 20 items: conversation cards, and sentences
  that the learner reads well. The README has the rules, under “Speak mode”.
- `0057` adds the `speaking` table, for the separate speaking schedule of a known sentence.
- `0058` adds Lesson 11 of the bakery cafe deck: 30 conversation cards. They have 167 new
  recordings, which speech recognition checked.
- The recorder of the learner's voice was tested with a fake microphone only.

The migrations were tested on an export of the live data (`output/deploy/backup57.sql`,
ignored). Production has content revision 76, sync revision 7,827, 4,711 cards (4,401
active), and all 3,601 reviews stay. The export after the deployment is identical to the
tested copy. All 12 end-to-end tests passed.

## Switch that turns speech off — 2027-01-02

Deployed the frontend Worker (`137d599`, version `23828a4c`). The API Worker and the
production data did not change.

- The switch beside **Speak** on Today turns speech off on one device, for example on a
  train. **I can’t speak now** on a card does the same.
- Without speech, a conversation card asks in the answer format of the other cards, and a
  speaking session ends.

All 12 end-to-end tests passed before the deployment.
