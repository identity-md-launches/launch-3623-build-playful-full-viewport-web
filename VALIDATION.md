# Validation: changeme, fill the blank

Worker's record for this build. It is not an independent certification.

## Scope and assumptions

- One page, `dist/index.html`, built from `src/`. Reviewed flows: wink on hover, tap and selection;
  "Select the face"; filling the blank (empty, spaces, valid, Enter and button); removing a word;
  reload persistence; the full sentence and "Start a new sentence"; keyboard order; adding words
  inside a sandboxed iframe (with and without `allow-forms` / `allow-same-origin`).
- The two wishes are visible content: the fill-in-the-blank sentence ("leave room for the next person"
  is the fresh blank after every word) and the centred ASCII smiley that winks and whose characters
  can be selected.
- Static hosting cannot share words between visitors. Words are stored in this browser only, and the
  page says "Words stay in this browser." beside the blank, or "Words clear when you leave this
  page." when the sandbox blocks storage; no shared or live data is implied.
- "changeme" is used as the product name shown in the header, as written in the brief.
- No wallet, signing, key or password inputs. The only input is the one-word blank.
- Publication is done by the plane from the committed `dist/`; no publish command was run.

## Coverage (Better Interface, six domains)

| Domain | Status | Evidence |
| --- | --- | --- |
| Accessibility | Checked | Native `button`/`input`/`label` (no `form` submission, so a sandbox without `allow-forms` cannot block adding); one `h1`, `main`, `header`; visually hidden `h2` for the sentence; `:focus-visible` 2px black outline (style computed as solid in test); Tab order verified (face button, then blank); error uses `aria-invalid` + `aria-describedby`; polite `role="status"` for adds/removals; keyboard path to the wink via "Select the face"; targets 44px (probe: 0 under 44px); reduced motion removes the tilt transition (tested); no zoom cap in viewport meta. |
| Layout | Checked | Screenshots at 320, 390 (phone, touch) and 1440; no horizontal scroll at 320/390/1440; product and main action on the first screen at 390 (Add word bottom ≈ 685px of 844); content-driven breakpoints at 48rem and 72rem; logical properties used for sizes and borders. |
| Writing | Checked | Verb-first buttons ("Add word", "Remove last word", "Select the face", "Start a new sentence"); errors say how to fix, beside the blank; sentence case; no em dashes or emoji (probe). |
| Typography | Checked | One family, weights 400/700, five size tokens (probe: 3 used more than once, 5 total per width); headings `text-wrap: balance`, lede `pretty`; tabular numbers on the count; inputs at 28px+ (no iOS zoom); antialiasing on root; text selectable, branded `::selection`. |
| Colors | Checked | Primitive and semantic tiers; one filled action per view. Ratios computed from hex with the WCAG 2 formula: black/blue 15.65, slate/blue 7.13, red/blue 6.38, slate/white 9.58, white/black 21. Probe measured all rendered text as passing at 390 and 1440. |
| UI | Checked | Flat surfaces, no border+shadow pairs, no `transition: all` (named properties only), press scale 0.96, `rotate` transition with `cubic-bezier(0.2, 0, 0, 1)`, no endless motion. |

Unperformed sub-checks: WebKit/Safari and Firefox rendering; screen-reader session (a Playwright
check of roles/labels is not one); native 200% browser zoom (narrow viewports were checked instead);
forced-colors mode; physical touch devices (touch was emulated).

## Findings and fixes

| # | Severity | Location | Evidence | Fix | Recheck |
| --- | --- | --- | --- | --- | --- |
| 1 | High (UI) | `src/styles.css:169` (`.face-tilt::before`) | First 390/1440 screenshots showed a solid black square: the offset block was a negative-z child inside the card's own stacking context, so it painted over the white card and hid the black ASCII text. The probe could not see it (pseudo-element). | Moved the block to a wrapper `.face-tilt` whose `::before` paints before the positioned `.face-card`. | Screenshots at 390 and 1440 show the face; tests pass. |
| 2 | High (Accessibility/UI) | `src/Smiley.tsx:51` | Test "Select the face selects its characters" failed: winking replaced the `pre`'s single text node and the selection collapsed, so the face never stayed winking. | Render each row as its own `span`; the selection anchored on the `pre` survives the swap. Selection listener at `src/Smiley.tsx:19`. | Test passes: 199 characters selected, face winks, opens when cleared. |
| 3 | Medium (Layout/Typography) | `src/Chain.tsx:116`, `src/styles.css:199` | Probe `eyebrows` failed at 390: the header count "0 words added here" sat above the headline and the 14px caption above the big sentence, reading as kicker labels. | Count moved under the form notes; caption and its button set at body size. | Probe 16/16. |
| 4 | Low (Accessibility) | `src/styles.css:308` | Probe reported one control under the 44px comfortable size (the blank). | `min-block-size: 44px` on `.blank-input`. | Probe: 0 under 44px. |
| 5 | Low (Writing) | `src/Chain.tsx:66` | The example placeholder "sunny" in the blank looked like an already-filled word in the 390 screenshot. | Removed the placeholder; the visible label and underline carry the meaning. | 390 screenshot shows an empty blank. |

| 6 | High (UI) | `src/Chain.tsx:51`, `src/Chain.tsx:107` (was the `<form onSubmit>` and `type="submit"` button) | Reported by a reviewer and reproduced on the previous export: in `<iframe sandbox="allow-scripts">` (and `allow-scripts allow-same-origin`) "Add word" and Enter left the count at "0 words added here", and the console logged "Blocked form submission … 'allow-forms' permission is not set." | The form became a `div`; "Add word" is `type="button" onClick={add}` and Enter is handled by `onKeyDown` on the blank (`src/Chain.tsx:77`, skipped during IME composition). Validation, error and status code unchanged. | New tests embed the export in three sandboxes; each adds "hello" by button and "there" by Enter, "2 words added here", no blocked-submission message. |
| 7 | Medium (Writing) | `src/Chain.tsx:122`, `src/words.ts` `canKeepWords` | Reported and reproduced: with storage blocked (sandbox without `allow-same-origin`) the helper still said "Words stay in this browser." | `canKeepWords` probes a real write once on mount; the helper reads "Words clear when you leave this page." when it fails. | Tests check the hint against the frame's own storage probe in each of the three sandboxes. |
| 8 | Low (test) | `tests/interactions.mjs` "Start a new sentence" check | Failed once on rerun: focus moves one animation frame after the click and the check read it immediately (a debug run showed focus on the blank at 50 ms). | The test now waits up to 2 s for focus; the app is unchanged. | Passes. |

No open findings remain in the stated scope.

## Verification

Commands run on the final source (Node 24.21.0, npm 11.19.0):

- `npm run build` → `tsc --noEmit` passed, `vite build` wrote `dist/index.html` (1.19 kB),
  `dist/assets/index-*.css` (≈5.6 kB), `dist/assets/index-*.js` (≈148 kB), plus `favicon.svg`, `og.png`.
- `node tests/interactions.mjs --shots test/scratch/shots` with Playwright 1.64.1 and its
  Chromium headless shell (system libraries for Chromium were extracted outside the repository):
  **36/36 checks passed**. The export is served under `/ipfs/site/` to prove relative URLs, and
  also embedded in a parent page as `<iframe sandbox="…">` (served with
  `Access-Control-Allow-Origin: *`) for the three sandbox checks. Before the fix the same test file
  against the previous export gave 31/36: both sandbox findings failed as reported.
- `node .imd/reads/skills/design-critic/scripts/taste.mjs --out test/scratch/taste`: **16/16 passed**
  (render, layout, targets, contrast, casing, tracking, eyebrows, type-sizes, type-faces, glyphs,
  slogans, repetition, copy-budget 19 prose words at 390 and 1440, chrome, motion, share).
- Screenshots viewed: probe `390.png`, `1440.png`; test `phone-390.png` (winking after a tap),
  `desktop-1440.png`. They were written to `test/scratch/`, which is not submitted.
- Head: title, description, favicon, og:title, og:image (`./og.png`, 1200x630) present and resolving.

## Completion

Complete for the stated scope, verified in Chromium only. Remaining limitations: the unperformed
sub-checks listed under Coverage, and the system monospace font differs per OS (not bundled).
