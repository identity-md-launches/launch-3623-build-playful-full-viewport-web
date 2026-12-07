# Validation: changeme, ASCII island with leaping dolphins

This is the worker's own record for this build, not an independent certification.

## Scope and assumptions

- This job continues the ASCII island page (jobs 2 and 3). The island, the sun, the colours and
  the earlier interactions were kept; the page still has no visible title, hint or buttons, as the
  previous wish asked. The new wish, "add dolphins swimming around and jumping out of the water
  occasionally", was treated as visible page content and built as:
  - a pod of three ASCII dolphins swimming laps of the sea round the island
    (`src/island.ts:210`, `DOLPHINS`), shown as a dorsal fin with a white wake while swimming;
  - each one leaps out of the water on its own 7.5 to 10.5 s rhythm, rising, levelling and
    diving through three poses, with splashes where it leaves and re-enters the sea;
  - tapping a dolphin, or pressing D, makes it leap now (added as the page's new playful
    interaction); P pauses or restarts all motion.
- The opening frame catches one dolphin at the top of its leap, so the reduced-motion view and
  the share image (`public/og.png`, retaken from this build at 1200×630 with reduced motion) show it.
- Title, description and og/twitter tags in `index.html` now name the dolphins.
- No wallet, signing, key or password UI, and no inputs, forms or buttons at all (tested).
- Nothing is stored and nothing is fetched at runtime. The export is static: `dist/` with relative
  URLs (`base: "./"`). No publish command was run; the plane publishes the committed `dist/`.

## Coverage (Better Interface, six domains)

| Domain | Status | Evidence |
| --- | --- | --- |
| Accessibility | Checked | Canvas stays `role="img"`, focusable, with a live `aria-label` that now names the pod of dolphins. The keyboard path gained D (leap) and P (pause/restart all motion), both described in the `aria-describedby` text and announced in the polite status region (tested). Reduced motion: waves, drift and dolphins hold still on arrival (sea clock unchanged over 400ms, tested); a tap on a dolphin still plays that one 1.7s leap and then everything stops again (tested). Autoplay: the sea life runs on after a drag, so P was added as the way to stop all of it (guide, "Autoplay and timed UI"). |
| Layout | Checked | One viewport, no scroll at 320, 390 and 1440 (tested and probed). At 320 and 390 the leaping dolphin and a swimming one are inside the first screen (box test) and visible in the screenshots; at 1440 and 1200×630 all three are. |
| Writing | Checked | No visible copy. The description and label use plain sentences; the new title is five words after the name. No em dashes or emoji (probe). |
| Typography | Checked | Still one family at weight 700 on the canvas; dolphins are characters on the same grid, so they scale with the 10 to 17px type. Probe: type-sizes and type-faces pass. |
| Colors | Checked | Two new primitives (`--dolphin-300`, `--navy-900`) and three roles (`--color-dolphin`, `--color-dolphin-ink`, `--color-splash`), read by `readPalette`; no colour is hard-coded in canvas code. The dolphin ink is darker than its tile. Canvas colour pairs are decorative and were not measured. |
| UI | Checked | Flat; dolphins follow the island's tile-plus-ink language. Motion is a canvas loop that stops itself when nothing moves, honours reduced motion and P. |

Unperformed sub-checks: WebKit/Safari and Firefox rendering; a screen-reader session (Playwright
role and label checks are not one); native 200% browser zoom; forced-colors mode; physical touch
devices (touch was emulated); the iframe inside the real changeme host (a local parent page with
`sandbox` was used instead); contrast of canvas colour pairs.

## Findings and fixes

| # | Severity | Location | Evidence | Fix | Recheck |
| --- | --- | --- | --- | --- | --- |
| 1 | Medium (UI) | `src/island.ts:231` (dolphin art) | First draft was thin line art; in the 1440 screenshot the leaping dolphin read as a grey block and the swimmers as `_|\_` marks. | Redrawn as filled silhouettes: every character but the wake sits on the body tile, with flukes, fin, eye and beak. | 1440, 1200×630 and 390 screenshots show recognisable dolphins. |
| 2 | Medium (Layout) | `src/island.ts:210` (`DOLPHINS`) | In the 390 reduced-motion screenshot the opening leap sat on the island's right edge with its beak cut off by the viewport. Moving it to `START.yaw − 0.4` then put it at x = −33. | Start angle `START.yaw − 0.22`; leap height 0.62 to 0.5. | 390: leaping box x 33 to 172, inside the screen; test "dolphins, one mid-leap, are on the first screen" passes at 320 and 390. |
| 3 | Medium (UI) | `src/island.ts:507` | Where a leaping dolphin crossed the island (1200×630 shot), island characters showed through the gaps in its outline and the tail read as stray marks. | In the air, gaps inside each row plus one cell either side are cleared to the page colour, cutting the dolphin out like a sticker. | 1200×630 and 390 screenshots: clean silhouette over the beach. |
| 4 | High (Interaction) | `src/Scene.tsx:214` (`animate`) | Test "reduced motion: tapping a swimming dolphin makes it leap" failed; the sea clock read −0.002. The first rAF timestamp can precede the `performance.now()` taken when the loop starts, so time stepped back, the asked-for leap looked to be in the future, and the loop stopped at once. | `dt` clamped to at least 0 and `last` never moves back. | Test passes; full suite 70/70. |
| 5 | Medium (Accessibility, autoplay) | `src/Scene.tsx:309` (`togglePause`) | With dolphins swimming on after a drag, the drag was no longer a way to stop all motion (job 3's pause). There are no buttons (the previous wish removed them). | P pauses or restarts everything; reduced motion keeps it all off; both are in the screen-reader description. | Tests "P pauses all motion" and "P again restarts" pass. Limitation: there is still no visible pause control. |

No open findings in the stated scope beyond the limitation in finding 5.

## Verification

Commands run on the final source (Node 24.22.0), from the repository root:

- `npm ci`: installed from the lockfile (no dependency changes in this job).
- `npm run typecheck` / `npm run build` (`tsc --noEmit` then `vite build`): passed with no type
  errors. `dist/index.html` 1.39 kB, one CSS asset 2.35 kB, one JS asset about 161 kB,
  `favicon.svg`, `og.png`.
- `node tests/interactions.mjs --shots test/scratch/ishots` with Playwright 1.64 from the machine's
  global install (`IMD_PLAYWRIGHT` pointing at it, Chromium from the machine's Playwright cache):
  **70/70 checks passed**. The 56 earlier checks (head tags, no visible text or buttons or form
  fields, island colours, drift, drag, pitch limit, double-click/double-tap reset, sun wink by
  click/tap/Enter, keyboard path, resize, no console errors, 320/390 first screen and overflow,
  touch drag, sandboxed iframes) still pass, plus 14 new: the pod drawn with one dolphin mid-leap
  under reduced motion; the sea still under reduced motion; a tap making a swimming dolphin leap
  under reduced motion and the scene stilling after; dolphins moving with motion on; dolphins
  swimming on after a drag stops the drift; D sending a dolphin leaping with an announcement; P
  pausing and restarting; the description and label naming the dolphins; no console errors; and
  at 320 and 390 dolphins (one mid-leap) on the first screen.
- `node .imd/reads/skills/design-critic/scripts/taste.mjs --out test/scratch/taste`: **16/16
  checks passed** (render, layout, targets, contrast, casing, tracking, eyebrows, type-sizes,
  type-faces, glyphs, slogans, repetition, copy-budget, chrome, motion, share). I viewed its 390
  screenshot: island, sun and two swimming dolphins on the first screen.
- Own screenshots viewed: 390×844 and 1440×900 with reduced motion, 1200×630 (became `og.png`),
  and 390×844 with motion at 0, 1.5, 3 and 4.5 s showing swims and leaps.

Screenshots are in `test/scratch/`, which is removed before submission.

## Completion

Complete for the stated scope. Limitations: Chromium only; no visible pause control (P and
reduced motion are the ways to stop motion, since the previous wish removed the buttons); the
rendered checks listed above as unperformed.
