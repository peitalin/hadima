# Menus and controls polish

## Scope and coverage

Reviewed Study, Library, Progress, Settings, Import, and their shared controls. The app uses React, TypeScript, plain CSS, Lucide, and semantic theme tokens. Native selects, disclosures, and file inputs remain in use.

Conventions: user-provided AGENTS instructions, README, docs/focused-workspace.md, and docs/design/village-of-hollows.md. The existing Hollows artwork, density, typography, and five themes remain.

| Domain        | Evidence inspected                                                                                          | Result                                                                            |
| ------------- | ----------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| Accessibility | main.tsx controls, keyboard review, import list focus, axe on five Study/Settings themes and all main pages | Fixed naming and loading-state gaps; automated checks pass                        |
| Layout        | styles.css, French screenshots at 320px with 200% text, Study RTL check                                     | Flexible labels/counts, logical positioning, matching stale-message reading order |
| Writing       | EN/FR copy.ts, empty search and failed Progress states                                                      | Added filter reset and explicit recovery instruction                              |
| Typography    | Existing type scale, number styles, theme labels, import counts                                             | Relative heading/count sizes and wrapping labels                                  |
| Colors        | Existing semantic tokens, measured Study contrast and axe checks                                            | Consistent selected controls; no transient theme colors                           |
| UI polish     | Settings, disclosures, controls, import preview and disabled file input                                     | Clear selected surfaces, stable theme labels, bounded preview list                |

## Findings addressed

| Severity | Domain        | Location                   | Before                                                        | After                                                    | Why                                                              |
| -------- | ------------- | -------------------------- | ------------------------------------------------------------- | -------------------------------------------------------- | ---------------------------------------------------------------- |
| HIGH     | Accessibility | src/client/main.tsx:1444   | Progress loading used an unnamed spinner                      | Named status with visible loading text                   | Exposes loading to assistive technology                          |
| MEDIUM   | UI            | src/client/styles.css:1290 | Archive and language selection had different visual treatment | Shared primary selected surface and readable hover state | Makes selection consistent                                       |
| MEDIUM   | Layout        | src/client/styles.css:832  | Import counts used fixed column counts                        | Columns adapt to available text space                    | Enlarged French labels fit at 320px                              |
| MEDIUM   | Layout        | src/client/main.tsx:444    | Stale warning was visually moved ahead of its DOM position    | Warning appears first in DOM and layout                  | Aligns reading and visual order                                  |
| MEDIUM   | Accessibility | src/client/main.tsx:1200   | Import list scroll depended on browser focus behavior         | Named, focusable list with visible boundary              | Enables direct keyboard scrolling                                |
| MEDIUM   | Writing       | src/client/main.tsx:909    | Empty filtered results had no reset action                    | Clear filters resets search, archive filter, and deck    | Gives a direct route back to cards                               |
| MEDIUM   | Writing       | src/client/main.tsx:1433   | Failed Progress showed an icon and retry button               | Explains the failure and recovery                        | Makes the action understandable                                  |
| MEDIUM   | Layout        | src/client/styles.css:667  | Search icon used physical left positioning                    | Logical inline positioning                               | Keeps icon and field padding aligned in RTL                      |
| LOW      | Typography    | src/client/styles.css:893  | Theme names were small and competed with selection icon       | Larger wrapping label with dedicated remaining width     | Handles longer translated names                                  |
| LOW      | Accessibility | src/client/main.tsx:61     | Controlled fields relied on a root change handler             | Direct field handlers                                    | Removes React controlled-field warnings while retaining behavior |

## Verification

- `npm run test:e2e`: four tests passed in 31.1 seconds. This includes TypeScript, frontend build, API dry-run build, and Playwright.
- The expanded interface flow tests five Study and Settings themes with axe, then Library, Progress, and Import.
- French pages and import preview fit a 320px viewport with 200% text size. Screenshots are saved under `output/playwright/results/interface-Compact-review-e-ce27a-xt-resize-and-accessibility/`.
- Keyboard review, focus indicators, furigana, import-list focus, and empty-search reset passed.
- Existing scenarios passed for sync conflicts, backup restore, Jev outcomes, audio, and 703-card import.
- Removed color transitions after the first run exposed transient contrast failure during theme switching. The next full run passed.
- Inspected desktop Settings and enlarged mobile import screenshots. The normal app server is running on port 5173.

Not verified: physical mobile devices, screen-reader speech, operating-system file picker appearance, and browser page zoom. The automated enlargement check changes root text size to 200%. Error recovery and restore logic received source review and existing flow coverage, not exhaustive fault injection for every control.

## Verdict

Approve for the inspected scope. No HIGH findings remain in the checks above. The unverified platform checks remain outside this verdict.
