# UI simplification review

Date: 2026-10-09

Verdict: **Approve within the reviewed scope.** All findings below are fixed. No high-severity findings remain in that scope.

## Scope and conventions

This review covers the study flow, shared navigation, and Library hierarchy. It includes answer entry, manual ratings, classified feedback, saving, retries, and keyboard focus. Existing end-to-end scenarios also exercise stale reviews, device conflicts, audio, and learner corrections.

Settings uses the revised shared styles and shorter headings. Its deeper controls, import workflows, and restore workflows did not receive a comprehensive visual audit.

The app uses React, TypeScript, plain CSS, Lucide icons, and four semantic color themes. The API and frontend remain separate Workers. The changes follow the supplied AGENTS.md instructions, existing app patterns, README, and implementation plan. No additional design framework was added.

## Domain coverage

| Domain | Review and changes |
| --- | --- |
| UI | Reduced borders and decorative chrome; retained clear controls and focus states. |
| Layout | Removed the sidebar and duplicate progress; consolidated navigation and deck selection. |
| Typography | Removed the oversized study slogan; used responsive type, relative sizes, and readable form text. |
| Accessibility | Checked keyboard operation, names, validation, focus, contrast, text resizing, and automated rules. |
| Colors | Preserved all four palettes; separated interactive borders from decorative borders. |
| Writing | Removed repeated answers, rating instructions, technical status text, and source metadata from study feedback. |

## Ranked findings and fixes

| Severity / domain | Location | Before | After and reason |
| --- | --- | --- | --- |
| High / Colors | `src/domain/themes.ts:18`, `src/client/styles.css:84` | Sage input borders had approximately 1.37:1 contrast against the card. | A dedicated `controlLine` token gives tested control boundaries 4.99:1–7.17:1 contrast. This exceeds the 3:1 requirement in WCAG 1.4.11. |
| Medium / Layout | `src/client/main.tsx:187`, `src/client/main.tsx:324` | Sidebar content, headings, deck controls, and progress indicators competed with the card. | One navigation row, one deck selector, and one progress count keep the study task visible. Language selection stays in Settings. |
| Medium / Writing | `src/client/main.tsx:624` | Exact answers appeared twice. Rating instructions and manual-checking notices repeated. | An exact submitted answer appears once. Different answers remain available for comparison. One instruction explains the rating action. |
| Medium / UI | `src/client/store.ts:499` | Rating selection required a separate Continue action. | Selecting a rating saves and advances. Failed saves expose a retry action, with existing duplicate-save protection preserved. |
| Medium / Typography | `src/client/styles.css:284`, `src/client/main.tsx:422` | A large slogan and feedback heading dominated the study content. | The prompt and answer lead the hierarchy. Form text uses 16px equivalent sizing, with relative units and unitless line heights. |
| Medium / Accessibility | `src/client/store.ts:429`, `src/client/store.ts:673` | Empty submissions and navigation focus needed clearer handling. Audio names did not consistently include their visible language. | Native validation identifies empty answers. Navigation moves focus to the content. Audio names include language and playback action. |
| Medium / Layout and Writing | `src/client/main.tsx:805`, `src/client/main.tsx:882`, `src/domain/card-content.ts` | Source lists preceded Library content. Source metadata could enter the reference answer when Romaji was absent. | One disclosure contains Markdown sources. Reference parsing separates metadata. Useful notes remain available on demand. |
| Low / UI | `src/client/styles.css:515`, `src/client/styles.css:995` | Shared decoration and hover behavior added visual noise. | Simpler surfaces use consistent spacing. Hover effects require a hover-capable pointer. Spinner animation respects reduced motion. |

## Verification

`npm run test:e2e` passed all **four scenarios**. This command also passed TypeScript checking, the frontend build, and the API build dry run. No deployment occurred.

The scenarios cover:

- Markdown import, audio, a lost-response retry, device conflicts, bilingual themes, and portable restore.
- Jev classifications, learner corrections, stale evaluations, timeouts, and scheduled reviews.
- Exact-answer deduplication, keyboard rating saves, French at 320px, 200% text resizing, RTL overflow, and accessibility checks.
- A 703-card import, paginated browsing, search, and atomic rejection of an oversized replacement.

The study feedback screen had **zero automated axe violations** in all four themes. The scan includes WCAG 2 A/AA, 2.1 AA, and 2.2 AA rules supported by axe.

| Theme | Control boundary | Rating text | Secondary text |
| --- | ---: | ---: | ---: |
| Sage | 4.99:1 | 11.25:1 | 4.99:1 |
| Plum | 5.26:1 | 11.13:1 | 5.26:1 |
| Pastel | 5.26:1 | 10.35:1 | 5.26:1 |
| Night | 7.17:1 | 12.22:1 | 7.17:1 |

These ratios use rendered control, text, and card colors. They do not constitute a complete audit of every color pair in the app.

Repeatable artifacts from the latest run:

- [Desktop feedback](../output/playwright/results/interface-Compact-review-e-c0b1b-xt-resize-and-accessibility/simplified-review-desktop.png)
- [French mobile feedback](../output/playwright/results/interface-Compact-review-e-c0b1b-xt-resize-and-accessibility/simplified-review-mobile-fr.png)
- [200% text resizing](../output/playwright/results/interface-Compact-review-e-c0b1b-xt-resize-and-accessibility/text-resize-200.png)
- [Library](../output/playwright/results/interface-Compact-review-e-c0b1b-xt-resize-and-accessibility/simplified-library.png)
- [Machine-readable verification](../output/playwright/results/interface-Compact-review-e-c0b1b-xt-resize-and-accessibility/interface-verification.json)
- [Full Playwright report](../output/playwright/report/index.html)

Manual screen-reader testing, physical mobile devices, Safari, and browser-chrome zoom were not tested. Text resizing at 200% was tested separately. Forced-color and reduced-motion rules received source inspection, without a full visual audit in those modes. Live Jev accuracy and production deployment are outside this review. Automated checks do not establish full WCAG conformance.

The build completed with warnings about Lucide's `use client` directives and a frontend chunk exceeding 500 kB. These warnings remain outside this UI simplification.
