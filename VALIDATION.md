# Validation: changeme, ASCII island with islanders

This is the worker's own record for this build (job 5), not an independent certification.

## Scope and assumptions

- This job continues the ASCII island page (jobs 2 to 4). The island, sun, dolphins and all the
  earlier interactions were kept. The new wish, "add little characters that can walk and swim.
  users can control by clicking it then move with arrow keys. take into account physics", was
  treated as visible page content and built as:
  - three islanders, Pip, Bo and Tiko (`ISLANDERS`, `src/critters.ts:44`), drawn as 3×3 colour
    blocks with black stick figures (`POSE`, `src/critters.ts`), billboarded and depth-tested in
    `renderFrame` (`src/island.ts`, "Figures");
  - real physics in `src/critters.ts` (fixed 1/120 s steps): gravity and ballistic jumps, feet on
    the heightmap, slopes that pull downhill, static and sliding friction, buoyancy and water drag
    in deep water, splashes, a lava bounce, a bouncy sea rim, and equal-mass bumping;
  - click or tap an islander to take hold of it (C from the keyboard); the arrow keys then move it
    relative to the screen, Space jumps, Escape lets go. Holding one stops the island's drift.
  - a move pad (six native buttons) shown only while one is held, so touch screens can steer;
  - unheld islanders wander, hop and swim on their own unless reduced motion or P is set;
  - a "click me" / "tap me" tag on Pip until the first hold, so the main action is visible on the
    first screen.
- The earlier wish's "no visible text or buttons" holds at rest; the pad is the one exception, while
  an islander is held, because the wish needs a way to steer on touch screens.
- Title, description and og/twitter tags in `index.html` name the islanders; `public/og.png` was
  retaken from this build at 1200×630 with reduced motion (it shows the three and the tag).
- No wallet, signing, key or password UI and no forms or inputs (tested). Nothing is stored or
  fetched at runtime. `dist/` uses relative URLs (`base: "./"`). No publish command was run.
- `package.json` and the lockfile are unchanged (the assignment forbids touching them), so the new
  physics test runs as `node tests/physics.mjs`, not as an npm script.

## Coverage (Better Interface, six domains)

| Domain | Status | Evidence |
| --- | --- | --- |
| Accessibility | Checked | Keyboard path for the new feature: C takes hold without a pointer, arrows move, Space jumps, Escape lets go (tested). Pad buttons are native `<button>`s in a named `role="group"`; arrows have names (Move away / closer / left / right); Enter on a pad arrow nudges. Pointer presses on the pad keep focus on the canvas; letting go hands focus back (finding 1). Changes are announced in the existing polite status region. Targets: islanders are hit-tested with slack up to 44px; pad keys are at least 44×44 (tested). Reduced motion: islanders stand still and swimmers do not bob; the held one still obeys (tested). Focus ring: the global 2px black `:focus-visible` outline also applies to pad keys. |
| Layout | Checked | One viewport, no scroll at 320, 390, 1440 with and without the pad (tested and probed). At 320 and 390 at least two islanders are on the first screen (tested; all three in the screenshots); the pad sits inside the screen in the bottom inline-end corner with safe-area insets (tested, finding 2). Logical properties (`inset-inline-end`, `inline-size`). |
| Writing | Checked | Tag copy follows the input: "tap me" on coarse pointers, "click me" otherwise. Buttons are verbs ("Jump", "Let go"). The pad note says who is held, what they are doing and how to steer, next to the controls. No em dashes or emoji (probe). |
| Typography | Checked | Canvas: one family at 700, islanders on the same grid. Pad: three sizes (`--fs-body` unused visibly, `--fs-small`, `--fs-arrow`), weights 400/700. The probe's type checks pass at rest; the pad state is not seen by the probe (it appears after a click), so its sizes were checked from source. |
| Colors | Checked | New primitives and roles in `:root` (`--color-critter-1..3`, `--color-figure-ink`, `--color-tag`, pad roles), read by `readPalette`; nothing hard-coded in canvas code. Contrast computed from the token values with the WCAG formula, not measured on rendered pixels: black on Pip's pink 11.0:1, Bo's violet 10.8:1, Tiko's orange 11.6:1, tag white 21:1, pad keys `#bfe3ff` 15.6:1. |
| UI | Checked | Flat; islanders use the island's tile-and-ink language. Pad: 2px border, no shadow, concentric radii (`--radius-pad` = key radius + padding), `transition-property: scale, background-color` 150ms ease-out, `scale(0.96)` on press only without reduced motion, hover gated by `@media (hover: hover)`. |

Unperformed sub-checks: WebKit/Safari and Firefox; a screen-reader session (Playwright role/name
checks are not one); native 200% zoom; forced-colors mode; physical touch devices (touch was
emulated with CDP); the iframe inside the real changeme host (a local sandboxed parent page was
used); rendered contrast of canvas pairs; the probe on the pad state.

## Findings and fixes

| # | Severity | Location | Evidence | Fix | Recheck |
| --- | --- | --- | --- | --- | --- |
| 1 | High (Accessibility, keyboard) | `src/Scene.tsx` `select` | Tests "after letting go, the arrow keys turn the island again" and "C takes hold…" failed: after clicking the pad's Jump, focus sat on that button; Escape removed the pad, focus fell to `<body>` and the keys stopped working. | Pad pointer presses `preventDefault` so focus stays on the canvas; letting go moves focus back to the canvas when it was in the pad. | Tests "pad: clicking Jump keeps focus on the scene", "Let go, pressed from the keyboard, … hands focus back" and both failing checks pass. |
| 2 | Medium (Layout) | `src/styles.css` `.pad` | Screenshot `islander-pad-390.png` (first draft): the flex pad stretched to 358px with an empty left half; "Let go" touched its key's edges. | Grid pad; the note takes the keys' width (`inline-size: 0; min-inline-size: 100%`); key columns `minmax(2.75rem, max-content)` with 0.75rem inline padding. | Recaptured at 390: compact pad, labels clear of the borders, inside the screen, no scroll. |
| 3 | Medium (Interaction, physics) | `src/critters.ts` `SLOPE_PULL` | Simulation: at 0.6 G a swimmer steered back to shore stalled at the waterline, flipping between walking and swimming, because the beach slope out-pulled the walk. | `SLOPE_PULL` 0.4 G, `STICK_SLOPE` 0.6. | `tests/physics.mjs`: "swimming back to shore climbs out onto land" and "the volcano can be walked up" pass; browser test "ArrowUp swims Pip back and it climbs out" passes. |
| 4 | Low (Performance) | `src/Scene.tsx` (terrain) | `useRef(buildTerrain())` rebuilt the 192×192 heightmap and shadows on every React render; holding an islander re-renders more often. | Built once with a lazy `useState` initialiser; the world likewise. | Source; all tests pass. |

Test-only correction: the sandboxed-iframe check read `data-yaw` straight after a double-click,
before the next frame published it; it now waits 100ms. Not a product defect.

## Verification

Commands run on the final source (Node 24.21.0), from the repository root:

- `npm ci`: installed from the lockfile (no dependency changes).
- `npm run typecheck`: exit 0. `npm run build` (`tsc --noEmit` then `vite build`): passed;
  `dist/index.html` 1.45 kB, CSS 4.27 kB, JS 171.81 kB, `favicon.svg`, `og.png`.
- `node tests/physics.mjs`: 14/14 passed (jump rise 0.154 against v²/2g 0.156; sea and back; buoyancy;
  lava; splash; rim; bumping; volcano climb to 0.83; wanderers walk, jump and swim).
- `node tests/interactions.mjs --shots test/scratch/ishots` with Playwright 1.65 (Chromium headless
  shell, from outside the repository): 111/111 passed, including 41 new islander checks
  (1440 with mouse and keyboard, 320 and 390 with emulated touch, motion on and reduced).
- `node .imd/reads/skills/design-critic/scripts/taste.mjs --out test/scratch/taste`: 16/16 passed
  (render, layout, targets, contrast, casing, tracking, eyebrows, type-sizes, type-faces, glyphs,
  slogans, repetition, copy-budget, chrome, motion, share). It measures the page at rest.
- Screenshots viewed (in `test/scratch/`, not committed): the probe's `390.png` (island, sun, three
  islanders and the "tap me" tag on the first screen), `phone-390.png`, `islander-pad-390.png`,
  `islander-swim-1440.png` (Pip swimming with its wake, name tag, pad), and `public/og.png`.

## Completion

Complete for the stated scope, with the limitations above: Chromium only, no screen reader or
physical devices, and the camera does not follow a held islander (one walked behind the volcano
is hidden until the view is turned). When a held islander paddles exactly along the waterline the
"walking"/"swimming" note and announcement can alternate.
