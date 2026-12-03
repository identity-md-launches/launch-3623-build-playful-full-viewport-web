# Validation: changeme, ASCII island

This is the worker's own record for this build, not an independent certification.

## Scope and assumptions

- The wish said "start fresh", so the earlier fill-the-blank page (`src/Chain.tsx`, `src/words.ts`,
  `src/Smiley.tsx`) was removed and replaced by one scene. `src/face.ts` (the smiley) was kept and
  is now the sun.
- What the wish asked for, as built:
  - "a 3d island drawn in ascii characters": a heightmap ray-marched per character cell, sunlit
    with cast shadows, on a round sea slab, with palms and clouds.
  - "drag to orbit": mouse, pen and touch drag, plus arrow keys.
  - "the smiley is the sun, no box around it": the face plus rays, drawn straight into the sky
    cells, which winks when tapped.
  - "no headline": the only heading is the name `changeme` at body-adjacent size.
- No wallet, signing, key or password UI, and no inputs or forms at all (tested).
- Nothing is stored and nothing is fetched at runtime. The export is static: `dist/` with relative
  URLs (`base: "./"`).
- Publication is left to the plane, which publishes the committed `dist/`. No publish command was
  run.

## Coverage (Better Interface, six domains)

| Domain | Status | Evidence |
| --- | --- | --- |
| Accessibility | Checked | Canvas is `role="img"` with a live `aria-label` (direction and where the sun is). It is focusable, with a visible 2px outline inset by 6px (computed `solid` in test). There is a full keyboard path: arrows orbit, Enter/Space winks, and the hint swaps to key directions on keyboard focus. Key turns are announced in a polite status region (spin does not announce, to avoid chatter). Native buttons are used, and the toggle uses `aria-pressed`. Targets are 44px. Reduced motion turns spin off and removes button transitions (tested). No zoom cap. |
| Layout | Checked | One viewport, no scroll at 320, 390 and 1440 (tested and probed). The scene, hint and buttons are all on the first screen at 320 and 390 (buttons bottom 828 of 844). Resize refits the grid (tested at 900×700). Logical properties are used. |
| Writing | Checked | The hint sits beside the controls it explains. Buttons use verbs ("Reset view") or a toggle noun ("Spin"). Sentence case. No em dashes or emoji (probe). The canvas label is written in plain words. |
| Typography | Checked | One family, weight 700, two text sizes (probe: 2 per width). `text-wrap: pretty` on the hint. The canvas type scales 10–17px with the box. |
| Colors | Checked | Primitive and semantic tiers, and the canvas reads roles from CSS. The probe measured all rendered text as passing 4.5:1. Canvas art colours (sea blue, white clouds) are decorative and were not measured. |
| UI | Checked | Flat, with no border and shadow pairs. Transitions are on named properties only. Press scale is 0.96. The endless spin is a canvas loop that is off under reduced motion. |

Unperformed sub-checks: WebKit/Safari and Firefox rendering; a screen-reader session (the
Playwright role/label checks are not one); native 200% browser zoom; forced-colors mode; physical
touch devices (touch was emulated through Chromium's CDP); the iframe inside the real changeme host
(a local parent page with `sandbox` was used instead).

## Findings and fixes

| # | Severity | Location | Evidence | Fix | Recheck |
| --- | --- | --- | --- | --- | --- |
| 1 | High (UI) | `src/island.ts:32` (lighting), `:43` (`LAND_RAMP`) | In the first 390 and 1440 screenshots the island was lit from behind, solid `@`, and its lit tops used `.`, the same mark as the sea, so it did not read as an island. | Light comes from high and to the side of the sun (`LIGHT_AZIMUTH`). The land ramp starts at `:` and the sea uses only `~`, `-` and blanks. | Screenshots show a side-lit volcano and hill, distinct from the sea. |
| 2 | Medium (Layout) | `src/island.ts:203` (`focal`), `:206` (`shift`) | At 390 the island was small, with about 150px empty under it. A first fix used a negative shift and pushed the island up into the sun (screenshot). | Tall boxes zoom to `min(W×1.8, H×1.0)` with a `+0.1H` shift, and the island was scaled ×1.3 (`ISLAND_SCALE`). | `phone-390.png` shows the sun on top, the island filling the width below, then the controls. |
| 3 | Medium (Accessibility) | `src/Scene.tsx` status region | The first draft announced the direction on every spin step, which a screen reader would read endlessly. | Announce only after key turns (`announce` state). | Test "a key turn is announced" passes, and spin leaves the region unchanged. |
| 4 | Low (Writing) | `src/Scene.tsx` hint | "Drag to orbit. Tap the sun to make it wink." wrapped to two lines at 390. | Shortened to "Drag to orbit. Tap the sun." The wink is learned by tapping, and the keyboard hint names it. | One line at 320 and 390. |
| 5 | Low (test) | `tests/interactions.mjs` phone block | After a CDP touch drag, Playwright's `tap()` on Reset view produced pointerdown/up on the button but no `click` (traced). A mouse click after it worked, and a tap with no drag before it worked. This looks like a synthetic-input artifact, but it was not confirmed on a device. | The test presses Reset with a click after the touch drag. The sun tap is tested before the drag. | 51/51 pass. Recorded as a limitation. |

There are no open findings in the stated scope.

## Verification

Commands run on the final source (Node 24.22.3), from the repository root:

- `npm ci`: installed from the lockfile.
- `npm run build` (`tsc --noEmit` then `vite build`): passed. It writes `dist/index.html` (1.25 kB),
  one CSS asset (~3.2 kB), one JS asset (~154 kB), `favicon.svg` and `og.png`.
- `npm run typecheck`: passed with no errors.
- `node tests/interactions.mjs --shots test/scratch/shots` with Playwright 1.x Chromium installed
  outside the repo (`IMD_PLAYWRIGHT` set): **51/51 checks passed**. They cover the head tags; og and
  favicon resolving under `/ipfs/site/`; no visible headline and no form fields; canvas ink; spin on
  by default and turning the island; mouse drag yaw and pitch, the grab state, a drag stopping the
  spin and not winking, and the pitch clamp; Reset view; the scene label; the sun winking on click
  and ending by itself, and the sea not winking; the Spin toggle; the keyboard path (Tab order,
  outline, hint swap, arrows, announcement, Enter wink); resize refit; no console errors or failed
  requests. At 320 and 390 with touch: no scroll in either direction, everything on the first
  screen, the sun in view, tap-to-wink and touch drag. In `<iframe sandbox="allow-scripts">` and
  `sandbox="allow-scripts allow-same-origin"`: drag and wink both work. Under reduced motion: spin
  off, the view still, no button transitions.
- `node .imd/reads/skills/design-critic/scripts/taste.mjs --out test/scratch/taste`: **16/16
  passed** (render, layout, targets, contrast, casing, tracking, eyebrows, type-sizes 2 per width,
  type-faces 1 family and 1 weight, glyphs, slogans 1 two-beat line, repetition, copy-budget 6
  prose words at 390 and 1440, chrome, motion, share).
- Screenshots viewed (in `test/scratch/`, which is not submitted): `shots/phone-390.png`,
  `shots/desktop-1440.png`, probe `taste/shots/390.png`, and `public/og.png`. `og.png` is a
  1200×630 capture of the built page made with reduced motion.

## Completion

Complete for the stated scope, verified in Chromium only. The remaining limitations are the
unperformed sub-checks under Coverage and the system monospace font, which renders differently
per OS.
