# Focused workspace implementation

The selected mock is implemented in the study flow and shared visual styles.

- Desktop Study uses two columns: the prompt on a tinted surface, then answer entry or feedback.
- Screens at 760px or below use a single column. Ratings remain in a two-column grid.
- Japanese prompts use a system Mincho serif stack. Answers use the existing Georgia serif stack.
- The header uses a plain wordmark and a filled active navigation button.
- Library retains search, deck selection, import, and history. Cards appear as separated rows.
- Progress shows unboxed totals and seven days of actual review counts. Day boundaries follow the learner's saved timezone.
- Settings retains all existing controls and themes.

The mock's sample collections and statistics are not embedded in the app. Library remains a card browser with its existing deck selector.

## Polish review

| Severity | Location | Before | After | Why |
| --- | --- | --- | --- | --- |
| Medium | `src/client/styles.css` | Prompt and answer occupied one vertical panel at every width. | Separate desktop columns stack below 760px. | The selected design gives each task a clear area. |
| Medium | `src/client/styles.css` | Boxed Library cards and boxed totals repeated surface boundaries. | Library uses rows; totals use typography and space. | Borders now identify useful groups. |
| Medium | `src/client/main.tsx` | Brand repeated a boxed initial beside the name. | One wordmark. | Removes duplicate decoration. |
| High, fixed during verification | `src/client/styles.css` | Reading text reached only 4.22:1 contrast on the new Sage panel. | Reading text uses the selected-surface foreground token. | Restores readable small text on the tinted surface. |

Study interactions retain direct rating saves, retry protection, evaluator corrections, audio controls, and keyboard focus. No new motion was added.

## Verification

The existing end-to-end suite covers imports, real audio, review retries, device conflicts, Jev outcomes, corrections, themes, language, and large collections. The interface scenario also checks all four themes with axe, French at 320px, 200% text resizing, keyboard review saves, and the new activity chart.

Screenshots and a repeatable trace are generated under `output/playwright/results/`. The full report is in `output/playwright/report/index.html`.

Not verified: physical mobile devices, screen-reader speech, and browser-chrome zoom. The 200% check increases text size. Existing Lucide directive and bundle-size build warnings remain.

Result: all four end-to-end scenarios passed. TypeScript, frontend build, and API dry-run build passed. The study screen produced zero axe violations in all four themes.

Verdict: **Approve** for the inspected scope.

A final browser check also verified direct navigation to Progress after correcting its initial loading path. At 320px, chart labels fit without horizontal overflow. TypeScript passed again after this correction.

## Navbar controls

A search field sits in the center of the desktop navbar. Navigation sits on the left and deck/mode selectors sit on the right. Study and Library show the deck selector in the navbar. Study also shows its mode selector. Narrow screens wrap the selectors beneath navigation. The card remains centered in the workspace. The selectors keep native keyboard behavior and accessible labels. The side rail and its toggle state are removed.

## Lesson and deck search

The header search button, Cmd+K, and Ctrl+K open one native modal dialog. Search matches all query words against deck titles, tags, source paths, and full Markdown lesson content. Matching ignores case and Latin accents while preserving Japanese voicing marks. The current deck selection does not restrict search. Arrow keys move through results. Enter opens the focused result, or the first match from the search field. Escape closes the dialog and restores focus.

A selection filters Library when opened there. Other pages open Study for the selected deck. Selection waits while an answer is checking or saving. The search resets when closed. Interface copy supports English and French.

The interface E2E flow checks both shortcuts, initial focus, empty results, Escape focus restoration, keyboard selection, the chosen deck, accessibility, and a narrow French screenshot.

## Spaced repetition and study modes

The existing scheduler uses ts-fsrs 5.4.2 with a 90% target retention. Review submissions store before/after scheduling state, rating, timestamp, and scheduler configuration. Progress tracks difficulty, stability, repetitions, lapses, and the next due time. Learning, review, and relearning states use the same scheduler.

The Study navbar selects one server-side queue mode:

| Mode | Eligible cards | Order and limits |
| --- | --- | --- |
| Scheduled | Due cards and unseen cards | Existing learning/review priority and due order; daily new-card limit |
| All words | All active cards in the selected deck scope | Least recently reviewed first, unseen first; bypasses daily new-card limit |
| Hard words | Cards whose latest saved rating is Again or Hard | Highest FSRS difficulty first, then standard review order; includes cards not due |
| New words | Cards still in the new state | Source order; daily new-card limit |

Every mode returns at most 20 cards per session. Archived cards remain excluded. Child decks follow the existing deck scope. The latest rating follows saved progress version order. A later Good or Easy rating removes a card from Hard words on the next queue load.

These are filtered reviews with rescheduling enabled, following the default described in [Anki’s filtered-deck documentation](https://docs.ankiweb.net/manual/filtered-decks). All words and Hard words can review cards early. Every rating updates the saved FSRS schedule. There is no schedule-preserving preview mode in this change.

`GET /api/study?mode=scheduled|all|hard|new&deck=...` validates the mode at the request boundary. Omitting mode selects Scheduled. The UI mode is a session choice; saved progress remains shared across devices. Stats always use the Scheduled queue, independently of the selected mode.

Verification extends the interface E2E flow: save Good and Hard reviews, confirm the hard-card filter from the UI and API, confirm empty New and Scheduled queues, retrieve reviewed cards through All words, and reject an invalid mode. Screenshots are saved as `study-modes.png` in the Playwright result directory.

## Study progress widgets

Three widgets sit below the card: completed cards in the current session, reviews saved today, and cards due now. Session progress replaces the old standalone counter. Today's reviews use the existing server activity totals and the saved study timezone. Due counts include all decks and exclude unseen cards.

The existing stats endpoint supplies collection-wide figures. Stats refresh when study loads, after a saved review, on navigation to Study or Progress, and during the existing visible-page sync. A failed stats request shows a retry action without blocking study. Unknown totals show a dash rather than zero. The widgets stack at narrow widths and retain solid surfaces over the wallpaper.

The interface E2E flow verifies that saving a review increments both the session progress bar and today's review count. Existing screenshots capture the widgets at desktop, 320px, and enlarged French text sizes.
