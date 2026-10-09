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
