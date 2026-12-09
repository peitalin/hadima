# Village of Hollows

A Made in Abyss theme based on the user's supplied village and pink hollow references.

## Palette

| Role | Color | Use |
| --- | --- | --- |
| Warm limestone | `#F3EDE2` | Page background |
| Ivory | `#FFF9EE` | Reading and form surfaces |
| Pale moss | `#E4E8D5` | Prompt panel and selected surfaces |
| Deep moss | `#45604A` | Primary actions and focus |
| Charcoal moss | `#343D35` | Main text |
| Mineral pink | `#D99AA9` | Decorative accent and companion |
| Rose clay | `#F5DFDF` / `#843F50` | Retry background / text |
| Muted gold | `#F1E4BF` / `#74551D` | Hard rating background / text |
| Lichen | `#E1EBD6` / `#38593C` | Successful recall background / text |
| Dusty violet | `#E7E0EE` / `#645075` | Easy rating background / text |

All existing semantic tokens are filled by the new theme. Text stays on solid surfaces. Decorative images contain no controls or required information.

## Artwork

Generated with the built-in image generation tool, then copied into the project:

- `public/themes/hollows/village.png`: panoramic village artwork adapted from the supplied tree-village image. It fills the viewport as a fixed wallpaper beneath an ivory wash. Cards retain solid surfaces for readability.
- `public/themes/hollows/companion.png`: transparent, three-cell Maaa atlas adapted from the supplied anime references. Cells are neutral, elated, and in despair. The revised anatomy has a long sagging body, tiny eyes, jointed arms, tears, and drool.

The generated originals remain in the Codex generated-images directory. The app serves only the project copies. These are transformed illustrations, not extracted animation frames.

### Companion prompt

Create a faithful anime Maaa character sprite atlas from the user's full-body raised-arms and crying references. Preserve the elongated sagging sack-like pink body, cream front down to the folded bottom, tiny widely spaced shiny brown eyes, odd mouth with two teeth, drool, and long irregular jointed tubular arms. Use flat anime cel shading and thin brown contours. Avoid round fluffy hamster proportions, chibi styling, plush texture, large eyes, tufts, bunny feet, and sparkles. Exactly three full-body figures in equal square cells of a 3:1 transparent atlas: neutral vacant stare with dangling arms; elated with both arms overhead; despair with a slumping body, streaming tears and drool, and an open wailing mouth. Keep entire figures within their cells, with no background, ground, text, subtitles, or borders.

### Village prompt

Use case: style-transfer. Transform this Village of Hollows environmental reference into a wide panoramic decorative banner asset for a personal language study app, landscape 3:1. A quiet empty elevated village of organic ivory and rose mineral towers, hollow rounded doorways, winding root bridges and moss around a huge distant ancient tree. Preserve the beautiful strange geological palette and hand-painted anime background feeling. Warm misty ivory light, sage and deep moss, faded mineral pink, dusty mauve, tiny muted gold lights. No characters, no people, no writing, no UI, no black borders. Fine watercolor-gouache architectural detail toward sides, calm softer luminous center. This is decorative world-building around a readable app, not a screenshot or a logo. Full bleed finished landscape.

## Behavior

- Correct and minor-issue assessments show the elated pose.
- Partial and incorrect assessments show the despair pose.
- Questions, manual recall, unavailable checks, and uncertain assessments show the neutral pose.
- Learner corrections update the pose from the effective assessment.
- The existing text and icons remain the source of correctness information.
- Other themes do not render or load the decorative elements.

The companion now appears through an 88×56px crop above the card edge, showing only its head. The prompt and answer text are centered. Success lifts the elated face by 6px and tilts it −4°. Failure lowers the crying face by 10px and tilts it 5°. Feedback uses a 150ms opacity transition and a 250ms transform transition with cubic-bezier(0.23, 1, 0.32, 1). It has no looping, screen shake, confetti, or delay before the next card. Reduced-motion mode uses a still pose. CSS transitions can reverse when an assessment changes. No animation library was added.

## Verification

The multiple-choice end-to-end scenario checks the retry pose after a wrong choice, the peek above the card, reduced-motion behavior, and phone ratings. It produces `hollows-retry.png` and `hollows-phone-retry.png`. The interface scenario includes the theme in its automated contrast and accessibility checks.

Physical-device motion feel and screen-reader speech are not verified. Decorative sprites are hidden from assistive technology.

The revised Maaa atlas was generated with the built-in image tool. It replaces the earlier fluffy character in the same project asset path. The feedback heading now follows learner corrections, matching the companion pose.

### Measured theme contrast

| Pair | Ratio | Threshold |
| --- | ---: | ---: |
| Control outline / ivory surface | 4.32:1 | 3:1 |
| Rating text / ivory surface | 10.74:1 | 4.5:1 |
| Secondary text / ivory surface | 5.62:1 | 4.5:1 |

These values were measured from rendered colors in the interface end-to-end scenario. The Village of Hollows study screen had zero automated axe violations. This is scoped automated verification, not a complete accessibility certification.
