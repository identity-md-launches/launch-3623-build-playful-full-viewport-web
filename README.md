# changeme: ASCII island with leaping dolphins

A playful, full-viewport page for changeme. A 3D island drawn in bold ASCII characters floats on
a round slab of sea under a big ASCII smiley sun. The island is in colour: a sandy beach, green
hills, clay volcano slopes and a crater of bubbling red lava with grey smoke rising from it, each
character on a solid colour tile so the island stands out against the light blue sky. A pod of three
ASCII dolphins swims round the island and every so often one leaps out of the water with a splash.
There is no visible title, hint or button: the scene is the whole page.

- Light blue `#BFE3FF` page, bold monospace type, after the fivewords visual reference.
- The island drifts round on arrival (not with reduced motion). Drag it (mouse, pen or touch) to
  orbit; that also stops the drift (the dolphins keep swimming). Tap a dolphin and it leaps. Tap
  the sun and it winks. Double-tap anywhere else to return to
  the opening view. With the scene focused: arrow keys orbit, D makes a dolphin leap, Enter or Space
  winks, P pauses or restarts all motion, Escape resets. Reduced motion keeps everything still
  except a leap you ask for.
- Nothing is stored or sent anywhere. There are no wallet, signing, key or password fields:
  wallet interaction belongs to the separate changeme bar.
- Works inside an iframe sandboxed with only `allow-scripts` (tested).

The committed `dist/` is the static export. It uses relative URLs (`base: "./"`), so it works from
an IPFS gateway subpath or an ENS name.

## Install

```sh
npm ci            # Node 20+; installs from package-lock.json
```

## Preview

```sh
npm run dev       # local dev server with hot reload
npm run build && npm run preview   # serve the production export from dist/
```

## Rebuild

```sh
npm run build     # tsc --noEmit (typecheck), then vite build into dist/
```

Commit the refreshed `dist/` along with the source, because the publisher serves the committed
export and does not rebuild. `public/favicon.svg` and `public/og.png` are copied into `dist/`
as-is. `og.png` is a 1200×630 screenshot of the built page taken with reduced motion, so retake
it if the scene changes.

## Check

```sh
npm run typecheck
IMD_PLAYWRIGHT=/path/to/playwright/index.mjs npm run test:interactions
```

`tests/interactions.mjs` serves `dist/` under a subpath (`/ipfs/site/`) and drives it in Chromium.
It covers: the dolphins (drawn, swimming, leaping on tap and on D, swimming on
after a drag, P pause, still under reduced motion, on the first screen at 320 and 390), no visible
text or buttons, the island's colours, the drift, drag to orbit (mouse and
emulated touch), the pitch limit, double-tap and Escape reset, tap and click on the sun, the
keyboard path, resize, reduced motion, first screen and overflow at 320 and 390, and the page
inside sandboxed iframes. Playwright is not a project dependency: install it
outside the repository and point `IMD_PLAYWRIGHT` at its `index.mjs`.

## Results recorded for this build

Run on the final source, 2026-12-07 (details in [VALIDATION.md](VALIDATION.md)):

| Command | Result |
| --- | --- |
| `npm ci` | installed from the lockfile |
| `npm run build` (runs `tsc --noEmit` then `vite build`) | passed, no type errors; `dist/index.html`, one CSS and one JS asset, `favicon.svg`, `og.png` |
| `npm run typecheck` | passed |
| `node tests/interactions.mjs` (Playwright 1.64, Chromium) | 70/70 checks passed |
| `node .imd/reads/skills/design-critic/scripts/taste.mjs --out test/scratch/taste` | 16/16 checks passed |

Limitations: checked in Chromium only. WebKit/Safari, Firefox, a screen reader, native browser
zoom and physical touch devices were not tested. The wish removed the buttons, so there is no
visible pause control: P (or the reduced-motion setting) stops all motion, and dragging stops the
drift.

## Files

- `src/App.tsx`: page frame (screen-reader heading, scene)
- `src/Scene.tsx`: the canvas, colour tiles, animation loop, drag, keyboard, drift, dolphin taps,
  pause, wink, reset and the screen-reader description
- `src/island.ts`: terrain, lighting, colour bands, ray-marched character renderer, palms, smoke,
  dolphins (paths, leaps, poses, splashes), sun and clouds (pure, no DOM)
- `src/face.ts`: the smiley's two ASCII states
- `src/styles.css`: tokens and all styles
- `DESIGN.md`: design system of the final source; `VALIDATION.md`: review and check record
