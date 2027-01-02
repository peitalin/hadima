# Hadimar

A language study app with Markdown decks, FSRS scheduling, and one synced collection for each learner.
The frontend and API run in separate Cloudflare Workers.
D1 stores notes, preferences, answer attempts, and review history.
Private R2 objects store audio, images, and recovery backups.

## Run locally

Use Node 24 and npm.

```sh
npm ci
npm run dev
```

Open <http://127.0.0.1:5173>.
The API runs at <http://127.0.0.1:8787/api>.
Local migrations run automatically.
Local authentication accepts loopback requests only.
On the local server, the `hadimar_dev_learner` cookie signs in as another email, so you can try several learners.
Production requires Cloudflare Access configuration.

Choose **Try Everyday Japanese** to preview and import three authored cards with Japanese and English recordings.
The example recordings use macOS Kyoko and Samantha speech voices.
Importing the example creates real cards. Reviews persist in local D1.

The app also runs through its frontend Worker:

```sh
npm run build:web
npm run dev:frontend-worker
```

Open <http://127.0.0.1:8788> while the API is running.
Local data lives in `.wrangler/state`.
The E2E runner uses separate storage in `.wrangler/e2e`.

## Write decks in Markdown

Each file declares one deck. Each marked question declares one review card.
Keep the same card ID when you edit the wording or move the question.
Use a new ID when you change the learning target, card kind, or language pair.

```md
---
deck_id: everyday-japanese
title: Everyday Japanese
prompt_language: ja
answer_language: en
tags: [japanese, n5]
---

# Notes

Ordinary notes do not become cards.

<!-- card id="station" kind="recognition" audio_ja="media/station-ja.mp3" audio_en="media/station-en.mp3" -->

えきは どこですか。
?
Where is the station?
**Romaji:** eki wa doko desu ka.
**えき** — station · **どこ** — where.

<!-- card id="water" kind="recognition" -->

みず::water

<!-- card id="water-production" kind="production" prompt_language="en" answer_language="ja" -->

Water, please.::みずを ください。

<!-- card id="water-listening" kind="listening" audio_language="ja" audio_ja="media/water-ja.mp3" audio_en="media/water-en.mp3" -->

みずを ください。
?
Water, please.
```

Separate card blocks with a blank line.
A multiline card uses one standalone `?` between its sides.
Single-line cards use `::` outside inline code. Escape a literal separator with `\::`.
Code fences and unmarked text do not generate cards.
Each direction or listening exercise needs its own ID and schedule.
Supported language tags are `ja`, `en`, and `fr`.

Add `parent_deck_id` in frontmatter to create a child deck.
Import the parent before the child, or import both together.
Deck IDs and card IDs use letters, numbers, dots, hyphens, and underscores.

Use relative image paths, for example `![Station](media/station.png)`.
Supported media: MP3, WAV, M4A, PNG, JPEG, and WebP.
Raw HTML stays disabled in card rendering.
External images are excluded from import. Standard relative Markdown image syntax is supported.

Select a folder to preserve file paths, or select files together when they share one directory.
Preview lists added, edited, moved, archived, restored, and unchanged cards.
Removing a question archives its card and preserves its history.
Restoring the same ID reactivates its progress.
Submit both source and destination decks when moving cards.
Existing media references remain available when you import an edited Markdown file alone.

Imports allow 20 Markdown files, 1,000 cards, and 30 media files per request.
The total Markdown source can contain up to 1 MB per import.
Each media file can contain up to 4 MB. A request can contain up to 12 MB, including base64 encoding.
Backup restore uses the same 12 MB request limit in this release.
The provided syntax is a Hadimar contract inspired by Obsidian. It does not import arbitrary Obsidian plugin metadata.

## Sidebar and tabs

The sidebar holds search, the main pages, the deck tree, and Import, Settings, and Trash.
Trash lists the archived cards of every deck. Restore a card by importing its file again.
Drag the sidebar edge to change its width, or focus the edge and use the arrow keys.
Double-click the edge to restore the default width.
Hide the sidebar with « or ⌘\ (Ctrl+\ on Windows and Linux). Show it again from the tab strip.
The width, the hidden state, and the open tabs are saved on each device.
On narrow screens, the sidebar is a top bar and does not hide.

## Lesson pages

`/lessons` lists study pages with explanations, diagrams and practice tests. Now it has the seven
pages for the Tokyo food hygiene supervisor course. Each page is a static file under
`public/lessons/food-hygiene/`, behind the same sign-in as the app. The answers of a page stay in
the browser. They do not sync, and they do not change the schedule of a card.

Do not edit these pages or `src/client/food-hygiene-lessons.json` here. They come from
the source of the course, which is in another repository. Change them there, and then run `make hadima`
in that folder. An address under `/lessons/` with no page opens the list.

## Study menus

Choose a deck and a category independently. Categories include the subsection names
from the imported N5 manual. An authored card can define `**Category:** Food & drinks`
on its answer side. Categories filter the study queue before the 20-card session limit.

The answer format menu supports reveal-only flashcards, typing, and multiple choice.
After revealing an answer, choose an FSRS rating or skip without changing its schedule.
Star a card at the top of the review card to save it in synced Favorites. Shuffle changes the session order.
Cards without recordings can use the device's speech voices. Available voices depend
on the browser and device. Search results in Library can open an individual card.

Today shows the session, the last seven days, and what to study next:

- **Continue:** the lesson with the most recent review that still has new cards.
- **Suggested lessons:** at most three. A suggestion is the next lesson of a collection,
  a lesson with three or more cards rated Terrible or Hard, or the lesson with the most due cards.
  Practice studies only the cards rated Terrible or Hard.
- **Coming up:** the due reviews for the next seven days. New cards are not counted.

Progress shows your study over time. A deck menu limits the page to one collection.

- **Activity:** a calendar of reviews for the past year, with the current and longest streak.
- **Effort:** reviews, minutes, and new cards for each week. Minutes are an estimate from the time between reviews.
- **Recall:** the share of due reviews not rated Terrible, against the 90% target, and the cards you would recall today.
- **Lessons:** when you started and learned each lesson, its mean FSRS difficulty, and its recall in the first and last 25 due reviews.

Each chart has a table view with the same numbers.

Library lists one compact row per card: the prompt, the answer, the card kind, the lesson,
and the due date. Select a row to open its schedule and history. The play button studies the card.

Settings includes a pronunciation test and a confirmed progress reset. A reset keeps
cards, decks, and favorites, clears review history, and makes all cards new again.
Export a backup before resetting if you need to retain history.

## Speak mode

**Speak** on Today starts a session of up to 20 items from every deck. The learner speaks before any Japanese shows:

- **Conversation card:** somebody says a line in Japanese, and a cue in English tells the learner what to answer. The text of the line shows on request.
- **Known sentence:** the card shows the direct translation, and the learner says the Japanese. The app takes sentences of up to 32 characters that have a Direct and a Words line and an interval of a week or more.

Due items come first. New conversation cards and new sentences then take turns.
An item rated Terrible comes back at the end of the session, and the session ends after its last item.

A known sentence has a separate speaking schedule in the `speaking` table, so a mistake in speech does not change when the learner reads it.
`POST /api/speaking` saves its rating. A conversation card uses its normal schedule, and it asks the learner to speak in every study mode.
The reviews on the Progress page do not include the ratings of known sentences.

The switch beside **Speak** on Today turns speech off on this device, for example on a train. **I can’t speak now** on a card does the same.
Without speech, a conversation card shows the Japanese line and the cue, and it asks in the answer format of the other cards. A speaking session ends.

**Record** keeps the learner's voice for one item, to compare it with the natural voice. The recording stays in the browser and never goes to the server.
The R key starts and stops it. In a conversation, the other person has the other Japanese voice.

A `**Speak:**` line makes a conversation card. Its prompt and its answer are both Japanese:

```markdown
<!-- card id="bakery-cafe-speak-itsu" kind="production" prompt_language="ja" answer_language="ja" -->

このパン、いつ焼きましたか。
?
今朝焼きました。
**Speak:** Say that you baked it this morning.
**Direct:** This morning (I) baked (it).
**Words:** [["今朝", "this morning"], ["焼きました。", "(I) baked (it)"]]
**Reading:** このパン、いつやきましたか。
**Audio:** このパン、いつ焼きましたか？
**Answer audio:** 今朝焼きました。
**Notes:** Answer: けさやきました。 · kesa yakimashita.
**Notes:** The customer asks: (As for) this bread, when did (you) bake (it)?
```

## Study and sync

The study queue includes due learning cards, due review cards, and new cards within your daily limit.
The daily limit uses your selected timezone and applies across decks and devices.
Each session contains up to 20 cards. **Check for more cards** loads the next queue.

FSRS estimates the next review from your recall rating and prior review state.
The app pins `ts-fsrs@5.4.2`, its default parameters, learning steps, and a 90% target retention.
Review records preserve the card content, previous state, resulting state, rating, and scheduler configuration ID.
The SDK adapter supplies its required `elapsed_days` field. This deprecated field does not enter the domain or database.

Japanese and English recordings play on request. The speed control beside the play button has a slower and a faster button. The steps are 0.7×, 0.8×, 0.9×, 1×, and 1.1×. The `<` and `>` keys step the speed too.
A listening card shows its text beside its audio, so you hear and read it.
A Japanese listening card can leave out the prompt recording. It then plays the cached Chirp recording of its Reading or Audio line.
Every Japanese prompt plays by itself when it shows, also a kanji card.
A Japanese answer plays by itself once when it shows. It uses the card's Japanese recording, or else its cached Chirp recording. The button beside the answer plays or stops it.
The **Pronounce cards and Japanese answers automatically** setting controls both automatic plays.
The interface supports English and French. Each card declares its own prompt and answer languages.

Enter shows the reference beside your typed answer, and you rate your recall. Shift + Enter inserts a new line.
The app does not check typed answers. Multiple choice checks the choice against the answer key.
Outside a text field, Space plays the prompt. Enter shows the answer, and after the answer it chooses the suggested rating, or Good.
Feedback presents the reference answer and four recall ratings. A rating above Again after a wrong choice records your correction of the answer key.
Selecting a recall rating saves the review and advances to the next card.
You never scroll to answer or rate. If a card is taller than the screen, the answer controls and the ratings stick to its bottom edge, and the card scrolls under them. After the answer shows, the page scrolls the least distance that shows it above the ratings.
Short choices, such as the option numbers of a practice test, share one row.
On a phone a question with four choices fits the screen, so the page does not scroll. The format buttons show icons, the audio shares the row of the star, and **Show answer** shares the row of the choices' label.
A failed save keeps the answer visible and offers **Retry saving review**.
A checked choice never advances the schedule on its own.

Clients refresh a consistent snapshot on focus and every 15 seconds while visible.
ETags avoid downloading unchanged snapshots.
Reviews carry a unique request ID, card content hash, and expected progress version.
D1 applies each change with a guarded transaction.
An identical retry returns its saved result. A stale review returns HTTP 409.
The browser keeps typed drafts and unsent answers and ratings, and sends them in order when the server answers.
An open window can stay in use after the Cloudflare Access sign-in expires. The app then shows **Sign in**.
That button loads the page again, so the learner signs in and the app sends the unsent answers.

## Define themes

Edit `src/domain/themes.ts` to add a theme.
Use a unique ID containing letters, numbers, dots, hyphens, or underscores.
The catalog contains Light, Dark, and Village of Hollows.
A theme has a base palette and accents. The base defines the frame, panel, surfaces, text, lines, errors, success, and recall ratings.
Each recall rating has a tint, text on that tint, and a solid fill. The suggested rating uses the solid fill.
The accents are focus, primary, selection, and the wordmark accent.
Light and Dark share neutral bases with neutral accents.
Village of Hollows has a warm parchment base, the village art behind the page, and the companion on the study card.
The frontend applies these values as root CSS variables.
Theme selection and interface language sync through the same versioned settings API.
A client displays Village of Hollows for an unknown theme ID and preserves the synced preference.
The browser caches confirmed display preferences for its next initial render.

### Chart accents

The charts on Today and Progress use a chart accent, not the theme's primary colour.
The accents are Blue, Teal, Violet, Rose, Amber, and Sage. Pick one under Chart color in Settings.
Each accent defines tokens for light themes and for dark themes:

| Token                         | Use                                            |
| ----------------------------- | ---------------------------------------------- |
| `--chart`                     | Lines, dots, the current bar, finished lessons |
| `--chartSoft`                 | Other bars, lesson spans, earlier recall       |
| `--chartHeat1`–`--chartHeat4` | Heatmap days from few reviews to many          |

An empty heatmap day and an empty track stay neutral.
Blue, Teal, Violet, Rose, and Amber use the Radix scales that [oklch.fyi](https://oklch.fyi/color-palettes) lists as Blue, Teal, Purple, Pink, and Amber.
Each scale keeps one OKLCH hue and steps by lightness, so the levels stay apart with every colour vision type.
The solid and soft marks keep at least 3:1 against the surface of every theme, except the soft Amber mark on Village of Hollows (2.9:1). Neighbouring heatmap levels keep at least 1.28:1.

The setting `chartAccentId` syncs with the other settings. Its default is `null`, which uses the accent of the theme: Blue for Light and Dark, and Sage for Village of Hollows.
A chosen accent applies to every theme. Sage uses the Village of Hollows moss, so a Light or Dark user can pick it too.
The server rejects a new unknown accent ID with `invalid-settings`. An unknown ID that is already stored stays, and the client shows the theme's accent.
Stored settings and backups without the field read it as `null`, so no database migration is needed.

## Export and restore

Settings can export one JSON backup containing Markdown sources, media bytes, schedules, attempts, reviews, and preferences.
Keep exported files private. They contain your learning history and typed answers.
The browser previews a backup before replacement.
The API checks its schema, identities, references, scheduler configuration, media hashes, and sizes.
Before replacement, it writes the current collection to `recovery/<uuid>.json` in R2.
The restore transaction creates fresh collection, settings, and progress versions.
Pending writes from another device then fail their version checks.
Historical review versions remain intact.

To recover a server copy, find its key in your private R2 bucket and download it:

```sh
npx wrangler r2 object get hadimar-media/recovery/UUID.json --remote --file recovery.json
```

Import that JSON file through Settings. The UI does not currently list server recovery copies.
Keep regular portable exports. You can also use D1 Time Travel for database recovery after deployment.

## API for other apps

`src/domain/model.ts` defines the request and response schemas.
All endpoints require learner authentication, including media.
Each learner has their own collection. The devices and apps of one learner share that collection.

## Learners

Any person who signs in through Cloudflare Access gets a collection at the first sign-in.
The `learners` table in D1 maps each email to its collection.
A new collection copies the starter decks of a starter collection, with new progress.
The `*` row sets the starter for an email that has no row: the Japanese N5 deck of collection 1.
A row with `can_import = 1` may import decks and restore backups. Other learners see a notice to email the owner.
These two actions write media to R2 and many rows to D1, so only listed learners use them.

To add a learner who may import, run a D1 statement such as:

```sql
INSERT INTO learners (email, can_import, starter_collection_id, starter_decks)
VALUES ('name@example.com', 1, 1, NULL);
```

`starter_decks` is a JSON array of root deck IDs, or `NULL` for every deck of the starter collection.
A content migration that adds rows must set their `collection_id`.

To change the content of a deck folder in production, write a content migration from a copy of the production database:

```bash
npx wrangler d1 export hadimar --remote --config wrangler.api.jsonc --env "" --output output/deploy/backup.sql
sqlite3 output/deploy/backup.sqlite < output/deploy/backup.sql
npm run content-migration -- --database output/deploy/backup.sqlite --decks decks/genki-1 --root genki-1 --out migrations/0016_name.sql --comment "What changed"
```

The script imports the folder into collection 1 of the copy and writes the same changes as SQL.
Like an import, it also stores the new file and line of a card that moved, for example after a file rename or new cards above it.
It does not apply the request limits of an import, such as 1,000 cards, because it sends no request. The Genki I folder has more than 1,000 cards.
Each statement changes only the collections that hold the root deck, so the copies of learners get the same content.
A new card gets new progress. Reviews and the progress of other cards do not change.

| Endpoint                        | Purpose                                                  |
| ------------------------------- | -------------------------------------------------------- |
| `GET /api/sync`                 | Consistent snapshot, `ETag`, conditional 304             |
| `GET /api/study?deck=ID`        | Queue and four server scheduling previews                |
| `GET /api/decks`                | Deck metadata and source                                 |
| `GET /api/cards?q=TEXT&deck=ID` | Active card search                                       |
| `GET /api/cards/ID/history`     | Reviews and answer attempts                              |
| `POST /api/answer-attempts`     | Store and classify an answer                             |
| `POST /api/reviews`             | Confirm a recall rating with version checks              |
| `POST /api/import/preview`      | Validate files and inspect changes                       |
| `POST /api/import/apply`        | Apply files at an expected content revision              |
| `GET, PUT /api/settings`        | Versioned shared preferences                             |
| `GET /api/themes`               | Complete theme catalog                                   |
| `GET /api/media/HASH`           | Authenticated media with byte ranges                     |
| `GET /api/stats`                | Review, rating, and due counts; weak cards per deck      |
| `GET /api/progress?deck=ID`     | Daily, weekly, streak, and lesson progress for a deck    |
| `GET /api/export`               | Portable backup                                          |
| `POST /api/restore`             | Validated replacement at an expected collection revision |

For example, a self-rated review body contains:

```json
{
  "kind": "self-rated",
  "id": "ce71fe33-0dfe-4e83-a129-8ff678f29cbc",
  "cardId": "station",
  "rating": "good",
  "expectedVersion": 0,
  "contentRevision": "COPY_THE_CARD_HASH_FROM_THE_SNAPSHOT"
}
```

Reuse the exact body and ID after a lost response.
Generate a new ID for a new operation.
Treat HTTP 409 as a conflict and refresh the affected state.
Errors return `{ "error": { "code": "...", "details": [] } }`.
The first release uses full collection snapshots. It targets a personal collection rather than a large multi-user service.

## Deploy the two Workers

Create a D1 database and R2 bucket in your Cloudflare account:

```sh
npx wrangler login
npx wrangler d1 create hadimar
npx wrangler r2 bucket create hadimar-media
```

Replace the production D1 placeholder ID in `wrangler.api.jsonc`.
Keep the local environment separate.
Configure a Cloudflare Access application for your API hostname.
Set its audience, team domain, and exact frontend origin in the production variables.
The Access policy decides who can sign in. The API accepts any email that Access signs.
An empty or invalid configuration fails closed with HTTP 503.

The protected API hostname also serves the app through a service binding to the frontend Worker.
The browser uses same-origin API requests, so Cloudflare Access needs no cross-origin preflight configuration.

iOS asks for a Home Screen icon without the sign-in cookie, so Access answers with its login page.
The build therefore puts `public/apple-touch-icon.png` inside `index.html` (see `vite.config.ts`).

Set `ALLOWED_ORIGINS` to the protected API origin.
Open https://hadimar-api.n6378056.workers.dev and sign in.
The frontend hostname redirects to this address.
For another native or command-line client, obtain a short-lived Access user JWT and send `Authorization: Bearer <JWT>`.
The API validates the signature, issuer, audience, and expiration, and it takes the learner from the email.
Cloudflare service-token client credentials are not accepted as a learner identity.

Set the frontend's API URL in an ignored `.env.production` file:

```dotenv
VITE_API_URL=/
```

Then apply migrations and deploy each Worker:

```sh
npx wrangler d1 migrations apply hadimar --remote --config wrangler.api.jsonc --env ""
npm run deploy:frontend
npm run deploy:api
```

Instead of `wrangler login`, you can deploy with an API token. Put `CLOUDFLARE_API_TOKEN` and
`CLOUDFLARE_ACCOUNT_ID` in the ignored `.env` file. Wrangler reads them from there and then uses the token, not the login.
Do not load `.env` into the shell before a production build. Its local `VITE_API_URL` then overrides `.env.production`,
and the build sends API requests to `127.0.0.1:8787`. Before a deploy, check that `dist` has no `127.0.0.1:8787`.
The token needs Account · Workers Scripts · Edit for both Worker deploys, including the custom domain,
and Account · D1 · Edit for the migrations. Without Workers access, Wrangler fails with "No access to the specified service".

The frontend Worker serves static assets and the SPA fallback. It has no database binding.
The API Worker owns authentication, scheduling, media, and persistence.
Deployment and live Access verification require your Cloudflare account configuration.

## Verify changes

```sh
npm run build
npx playwright install chromium
npm run test:e2e
```

Stop local servers on ports 8787 and 8788 before starting the E2E runner.
The runner starts both Workers and a separate unconfigured production Worker on port 8790.
It resets only `.wrangler/e2e` and `.wrangler/e2e-production`.
It leaves `.wrangler/state` intact.

The browser scenario imports a deck, plays both audio languages, speaks a Japanese answer, retries a lost review response, checks two-device conflicts, edits and archives cards, changes French and theme preferences, and exports and restores a portable backup.
Further scenarios exercise a 703-card Markdown deck and multiple choice with the Village of Hollows companion and a learner correction.
The restore uses a backup in the evaluation format from before the AI evaluator was removed.
It also checks origin rejection, production authentication configuration, new-card limits, and delayed writes after restore.
Evidence lives in `output/playwright/results`: screenshots, a trace, portable backups, and `verification.json`.
Open the HTML report with `npx playwright show-report output/playwright/report`.
Compile-time fixtures check invalid card, schedule, and review branches.

### Japanese furigana

Add a hiragana reading on the answer side of a Japanese card:

```markdown
小麦粉
?
Wheat flour
**Reading:** こむぎこ
```

Study and Library display the reading above the kanji with native ruby text.
For mixed text, supply the full reading, including kana and punctuation:
`混ぜてください。` uses `**Reading:** まぜてください。` and annotates only `混`.
Katakana in readings is converted to hiragana. Cards with missing or unaligned
readings keep their original text. Readings do not change stored answers or grading.
The reading cannot be selected, so a copy of `短い` holds only the main text.

### Direct translations

A sentence or phrase card can have English that keeps the Japanese grammar:

```markdown
温泉に行ったことがあります。
?
I have been to a hot spring.
**Direct:** The experience of “went to a hot spring” exists.
```

The app shows the Direct line first and the usual English small below it. For a
Japanese answer, the Direct line is below the answer. Typed answers and choices
still use the usual English. Use the same words for the same pattern:

- は is “As for X,” and a topic is not the subject.
- Words that Japanese leaves out are in brackets: (I), (it).
- A clause inside the sentence is in quotation marks: “rain falls,” (I) think.
- あります and います are “exists”, 好き is “is liked”, ほうがいい is “the side of … is good”,
  and なければいけません is “if (I) do not …, (it) will not do”.
- 〜てください is “please …”, てから is “after (you) …,”, and まで is “until …”.
- について is “about …,”, として is “as …,”, and もの is “the thing”. In a test question,
  〜ものはどれか is “as for the … thing, which is (it)?”.
- 〜ないように is “so that (it) does not …”, and 切るように is “as if (you) cut”.

Leave the line out if it is the same as the usual English.

### Grammar points

A deck can explain its own grammar. Write a `## Grammar points` part before the
first card. In it, give each point a `###` title that is the same as the
`**Category:**` of the cards that practice it:

```markdown
## Grammar points

### 〜ので

**`reason + ので、result`** means “because (reason), (result)”.
```

The page of the deck then has a **Grammar** button, and the category of a card
opens the point of that card. The decks of one lesson share the points, if they have
the same parent and the same `lesson-…` tag. The app adds up to four examples to each
point: the first cards of that category that have a `**Words:**` line and an English
answer. The text can use tables, bold text and strikethrough.

### Word glosses, usage notes and speaker voices

After the answer is revealed, a card can show its Japanese line word by word: the
answer if it is Japanese, or else the prompt.
Each chunk is a button: the Japanese sits above its English meaning, both in
one of five theme colours (red, blue, green, orange, purple, then again). A tap
plays only that chunk; the round red button plays the whole line. Both use the
speed control. Add the chunks as one JSON line:

```markdown
**Words:** [["オレも", "I also"], ["元", "former", "もと"], ["ジムリーダー", "Gym Leader"], ["なんだ", "(you see)"]]
**Usage:** "I" — casual, male. Satoshi, Takeshi and many rivals use it.
**Voice:** Charon
```

The chunks join to that line, in Japanese order, with 1 to 8 chunks. A third
text is what Chirp reads for that chunk, such as kana for a kanji that it reads
wrongly alone (元 as げん). A line that is not valid JSON shows nothing. The
Usage line appears below the answer. The Voice line (`Aoede` or `Charon`) fixes
the voice of the prompt and its chunks for a speaker who is a woman or a man.
Cards without it use the card voice from the settings. `chirp-audition.ts`
makes one recording for each chunk, and only in the fixed voice. A chunk that
starts with っ, such as ってば, cannot be said alone, so it sounds like てば.
The Pokémon 1997 decks use all three lines. The Genki, N5, baking and food hygiene
sentences, and the Genki, N5 and baking phrases of two or more words such as 本当 + ですか, use
Words, with English that keeps the grammar: 温泉に "to a hot spring", ことが "the
experience of". The practice test questions have no Words or Direct line: the prompt
lists four options, and a Direct line would take the place of the answer number. Older
Context lines in the baking decks stay hidden.

### Multiple-choice reviews

Select **Multiple choice** in the card's **Answer format** menu. Choose an answer
with a click, or focus a choice with Tab and press Enter. The server checks the
choice against the saved answer. Correct and incorrect
results use the existing recall ratings, review history, and FSRS schedule.

Choices use up to four distinct answers from active cards in the same deck,
card kind, and language direction. Their order stays stable during a review.
Cards with too few choices or rich/long answers fall back to typing. Answers that
differ only in their end marks, such as "Wait!" and "Wait.", count as one. Alternative
answers separated by `/` or `;` are excluded from distractors when they overlap.
Authors should keep deck answers unambiguous; semantic synonyms are not inferred.

### Japanese pronunciation

Japanese prompts and Japanese answers use cached Google Chirp 3 HD MP3 recordings. Settings has a card voice and an answer voice.
Each is Female (Aoede, the default) or Male (Charon), and each has a Test button. Every recording exists in both voices.
The choices stay in this browser after reload. A browser saved before the answer voice existed uses its card voice for answers.
Uploaded prompt recordings take precedence. Other languages use browser speech.
An answer with kanji is read from its kana: the `**Notes:** Answer: <kana> · <romaji>` line, or a kana-only prompt such as `Write in kanji: かいしゃいん`.
A Japanese prompt without a cached recording, or with kanji and no `**Reading:**`, also uses browser speech.
The browser voice is only for text without a recording. If the network or the sign-in fails, the app says so and does not use that voice.
A missing file under `/audio/` returns 404 with `no-store`, so no browser keeps a wrong response for a year.

To generate audio after changing the syllabus, save the authenticated `/api/sync`
response to a local file, then run:

```sh
node chirp-audition.ts --project seams-501403 --collection /path/to/snapshot.json
```

The command validates the collection, selects explicit Japanese readings of the prompts and the answers, removes
exercise notation, and generates both voices under `public/audio/japanese/`.
Any JSON file with a `cards` array works too, such as the card payloads of a D1 query.
Unknown kanji require a `**Reading:**` entry or a reviewed reading in
`src/domain/japanese-audio.ts`. Review readings before generation.
The command lists prompts with kanji and no reading as `deviceVoice`. They get no recording.
For a long prompt such as a test question, add `**Audio:**` with the exact text to synthesize.
The Audio text can contain kanji. Learners do not see it, and the prompt shows no furigana.
Chirp reads a question that ends in `か。` with the falling tone of a statement. A reading that ends in a polite
question, such as `ですか。` or `ましたか。`, is synthesized with `？`, so it rises. `そうですか。` ("I see") keeps
its falling tone. An Audio line is used as written, so end a question there with `？`.
A kana-only sentence can also have the wrong word boundaries, pitch accent, or particle sound:
Chirp read `にさんにちやすんだ` as にさん + にちやすんだ, and the particle は in `きのうはろくじに`
as ha, so it said きのう + はろくじに. An Audio line with kanji for the word after the fault, such as
`にさんにち休んだほうがいいですよ。` or `きのうは六時に起きなければいけませんでした。`, fixes most cases.
Give each new sentence with kanji such an Audio line. A comparison of 272 sentences found a wrong pitch or pause
in 81 of the kana recordings: `きじ` got the pitch of another word, not of 生地, and `もっていくといっていました` stopped
before いって. Chirp reads some kanji wrongly in a sentence: 来ない as きない, 泡立て器 as あわたてき and 何分 as なんふん.
Write only that word in kana, as in `たけしさんはこないと思います。`.
Keep kana for a number that Chirp misreads: it reads `二三日` as にさんか or にじゅうさんにち.
Chirp gives a different take for each request, so you can also make several takes and keep the best one.
To check a doubtful sound, cut the recording just before it and transcribe the rest with a speech
recognizer. Without the context, the recognizer writes what it hears, not the expected word.
Chirp often drops the last vowel of a short word in kana that ends in す, つ, or し: it read `かえす` as "kais" and `けす`
as "kes". A speech recognizer still writes the correct word, so measure whether a vowel follows the last consonant.
Kanji without a `。` (`返す`, `消す`) gives the full vowel, and also the pitch of the correct word: `かえる` alone gets the
flat pitch of 変える, not of 帰る. Chirp reads `五月` as さつき, so that card uses `5月`.
Chirp also gives many short kana words the pitch of another word: `よる` (夜) got the flat pitch of 寄る. The table in
`src/domain/spoken-words.ts` gives the kanji that Chirp reads for such a word, on every card and in every sentence part.
If two words share one kana text, the table has one of them, and the card of the other word has an Audio line with its
kanji, such as `飼う` for かう. Check a new kanji first: Chirp reads 中 as ちゅう, 上 as じょう and 市場 as しじょう, and a
speech recognizer hides this, because it writes the same kanji. Those words stay in kana, with a better take.
To check the pitch, compare the recording with the accent of the word in a dictionary, such as the `aType` field of UniDic.
For a very short text, such as one kana, Chirp sometimes returns about 0.3 s of near silence.
The command does not save a take shorter than 0.4 s and asks again, up to 4 times. It also lists
saved files that are too short as `silent` and exits with an error. To fix one, give the card an
Audio line with a new text, such as `いる。` for `いる` or `ウ。` for `う`.
A particle card gives the sound of the particle in an Audio line: `わ` for は, `オ。` for を, `え。` for へ.
The other way round, Chirp reads a lone `は` as the particle wa and `歯。` as し, so the 歯 cards use `ハ。`.
It also read `アーモンドプードルとはくりきこ` with とは as a particle. The Audio line writes 薄力粉 in kanji.
A speech recognizer also makes its own mistakes, mostly on one or two morae: it wrote はたち as 20歳 and はやい as はいはい.
Before you replace a recording, compare it with new takes that the recognizer hears correctly.
Existing files are reused by a hash of the complete synthesis request. Playback
uses static assets and does not call Google. Keep these assets with the deployment.
Browsers cache these files for a year as `immutable`. To fix a recording, change the
synthesized text, for example with an Audio line. If a better take of the same text replaces a file
under the same name, give the file a revision in `src/domain/audio-revisions.ts`. Its address then
gets `?v=<revision>`, and every device loads the new file.
A kana answer that Chirp reads as another word takes its text from an `**Answer audio:**` line,
such as `書道` for しょどう, which Chirp read as 初動.
A fragment that starts with っ, such as って or ってば, has no sound of its own. Give it the word before
it: a third text in the Words line (`わかってるってば！`), or an Audio line with an example (`これってなに？`).
Chirp says ううん ("no") with the falling pitch of うん ("yes"), in every take. The files for ううん and
んなわけ come from the model `gemini-2.5-pro-tts` with the same voice names and a prompt that asks for the
pitch dip. Each has a revision, and a measured fall and rise of more than 4 semitones. Do not generate them again with Chirp.
Google credentials stay on the machine running the command (`gcloud auth login`).

For a small voice comparison, omit `--collection`. Open the resulting
`output/chirp-audition/index.html` through a local HTTP server.
