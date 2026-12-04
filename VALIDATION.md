# Validation: changeme, colourful ASCII island

This is the worker's own record for this build, not an independent certification.

## Scope and assumptions

- This job continues the ASCII island page (job 2). The scene, its renderer and its interactions
  were kept. What the wish asked for, as built:
  - "remove the changeme title": the visible `h1` is gone. The name stays as a screen-reader-only
    heading (`src/App.tsx:8`) so the page still has one heading.
  - "remove the 'drag to orbit and tap the sun' text": the visible hint is gone. Its directions
    moved into a screen-reader description tied to the canvas by `aria-describedby`
    (`src/Scene.tsx:342`).
  - "remove the buttons": Spin and Reset view are gone. Their jobs moved onto the scene itself:
    drag or a key turn stops the drift, and a double-tap / double-click or Escape returns to the
    opening view.
  - "add colors to the island so it stands out": land cells get a solid colour tile behind a
    darker character, in four bands (sand, grass, rock, lava) with lit and shaded tones. Palms are
    green and brown, the shallow water is teal, and grey smoke rises from the crater. The sea, sky
    and sun stay line art so the island is the coloured shape on the page.
- No wallet, signing, key or password UI, and no inputs, forms or buttons at all (tested).
- Nothing is stored and nothing is fetched at runtime. The export is static: `dist/` with relative
  URLs (`base: "./"`).
- Publication is left to the plane, which publishes the committed `dist/`. No publish command was
  run.
- `public/og.png` was retaken from the final build (1200×630, reduced motion), so link previews show
  the coloured island.

## Coverage (Better Interface, six domains)

| Domain | Status | Evidence |
| --- | --- | --- |
| Accessibility | Checked | The canvas is `role="img"` with a live `aria-label` (colours, direction, sun). It is focusable, with a 2px outline inset 6px (computed `solid` in test). Full keyboard path: arrows orbit, Enter/Space wink, Escape/Home reset, described in the `aria-describedby` text (tested). Key turns and resets are announced in a polite status region. One `h1` (screen-reader only). Reduced motion keeps the island still, including after a reset (tested). No zoom cap. |
| Layout | Checked | One viewport, no scroll at 320, 390 and 1440 (tested and probed). The canvas is the full 844px height at 320 and 390, and the coloured island and the whole sun are on the first screen (pixel test and screenshots). Resize refits the grid (tested at 900×700). |
| Writing | Checked | No visible copy, as the wish asks. The screen-reader description and canvas label use plain sentences and name the gestures and keys. No em dashes or emoji (probe). |
| Typography | Checked | One family, weight 700 on the canvas; the probe found at most 2 DOM sizes. The canvas type scales 10 to 17px with the box. |
| Colors | Checked | Primitive and semantic tiers; the canvas reads every colour from CSS roles (`readPalette`). Each island band's ink is darker than its tile. The probe measured DOM text contrast as passing. Canvas colour pairs are decorative art and were not measured. |
| UI | Checked | Flat, no borders or shadows. The drift is a canvas loop that is off under reduced motion and stops as soon as someone drags or turns the island. |

Unperformed sub-checks: WebKit/Safari and Firefox rendering; a screen-reader session (the
Playwright role and label checks are not one); native 200% browser zoom; forced-colors mode;
physical touch devices (touch was emulated through Chromium's CDP); the iframe inside the real
changeme host (a local parent page with `sandbox` was used instead); contrast of canvas colour pairs.

## Findings and fixes

| # | Severity | Location | Evidence | Fix | Recheck |
| --- | --- | --- | --- | --- | --- |
| 1 | Medium (Layout) | `src/island.ts:435` (`spread`) | With the controls gone the canvas got taller, and the first 390 probe screenshot showed the sun's right rays clipped at the edge. | The sky's horizontal spread tightens on narrow screens so the whole sun fits at the opening view; clouds use the same spread. | `390.png` and the 320 screenshot show the whole sun. Desktop is unchanged (`W × 0.62` still wins). |
| 2 | Medium (Accessibility, autoplay) | `src/Scene.tsx:221` (`hold`), `:249` (`reset`) | Guide, "Autoplay and timed UI": motion over 5s needs a way to stop it. The wish removed the Spin toggle, and my first draft restarted the drift 4s after every drag, so it could not be stopped. | No timed restart. A drag or key turn stops the drift for the visit; only a deliberate reset restarts it; reduced motion keeps it off throughout. | Tests "the drift stays stopped after a drag" and "reduced motion: a reset ... does not start the spin" pass. Remaining limitation: there is no visible pause control, because the wish removed the buttons. |
| 3 | Medium (UI) | `src/island.ts:76-77` | The first colour build showed a single red cell for the crater (1440 screenshot): the lava did not read. | `CRATER_RADIUS` 0.12 to 0.2, lava above `LAVA_LINE` 0.6. | The crater shows a row of red tiles with yellow `^`/`*` at 320, 390 and 1440. |
| 4 | Low (UI) | `src/styles.css:34`, `src/Scene.tsx:36` | White smoke puffs nearly vanished on the light blue sky (screenshot). | Smoke uses its own `--color-smoke` (slate). | Visible in screenshots. |
| 5 | Medium (Layout) | `src/island.ts:233` (`focal`) | At 390 the island used about two thirds of the width, with empty space around it once the controls were gone. | Tall boxes zoom to `min(W × 2.3, H × 1.05)`. | The island nearly spans the width at 320 and 390. |
| 6 | Low (Interaction) | `src/Scene.tsx:22` | The sandboxed-iframe double-click reset failed once in a full test run with a 320ms window, then passed on rerun. | Window widened to 450ms, close to common platform defaults. | Several full runs since then passed. |
| 7 | Low (test) | `tests/interactions.mjs:61` | The first "no visible text" check measured the text's own box, which spills past the 1px screen-reader clip, so it reported the hidden heading as visible. | Measure the clipping element instead. | Reports `[]`. |

There are no open findings in the stated scope beyond the limitation in finding 2.

## Verification

Commands run on the final source (Node 24.22.1), from the repository root:

- `npm ci`: installed from the lockfile.
- `npm run typecheck` (`tsc --noEmit`): passed with no errors.
- `npm run build` (`tsc --noEmit` then `vite build`): passed. It writes `dist/index.html` (1.35 kB),
  one CSS asset (2.21 kB), one JS asset (156.28 kB), `favicon.svg` and `og.png`.
- `node tests/interactions.mjs --shots test/scratch/shots` with Playwright 1.64.0 installed outside
  the repository (`IMD_PLAYWRIGHT` pointing at it, Chromium from the machine's Playwright cache):
  **56/56 checks passed**. They cover: head tags, and the og image and favicon resolving under a
  subpath; no visible text, no buttons, the screen-reader heading, no form/input fields; canvas
  ink and island colours (grass, sand, rock and lava pixels counted); the drift on arrival; drag
  to orbit (direction, pitch, grab cursor, stops the drift, stays stopped, no wink); the pitch
  limit; double-click reset that restarts the drift; the sun click wink and its end; a single sea
  click neither winking nor resetting; the keyboard path (Tab focus with outline, description
  text, arrows, announcement, Enter wink, Escape reset); resize; no console errors or failed
  requests; at 320 and 390 with emulated touch: no scroll, full-height canvas, coloured island and
  sun on the first screen, sun tap, touch drag, double-tap reset; reduced motion (still on arrival,
  after a drag and after a reset); and the page in iframes sandboxed with `allow-scripts` and
  `allow-scripts allow-same-origin`.
- `node .imd/reads/skills/design-critic/scripts/taste.mjs --out test/scratch/taste`: **16/16
  checks passed** (render, layout, targets, contrast, casing, tracking, eyebrows, type-sizes,
  type-faces, glyphs, slogans, repetition, copy-budget, chrome, motion, share). I viewed the 390
  and 1440 screenshots it wrote, plus my own at 320, 390, 1440 and 1200×630.

Screenshots are in `test/scratch/`, which is removed before submission.

## Completion

Complete for the stated scope. Limitations: Chromium only; no visible pause control for the drift
(the wish removed the buttons, so taking hold of the island is the pause); the rendered checks
listed above as unperformed.
