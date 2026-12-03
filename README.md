# changeme: ASCII island

A playful, full-viewport page for changeme. A 3D island drawn in bold ASCII characters floats on
a round slab of sea, and you drag it to orbit. The sun is a big ASCII smiley with no box around it.
Tap it and it winks. There is no headline.

- Light blue `#BFE3FF` page, black ink, white buttons, 2px black lines and monospace type, after
  the fivewords visual reference.
- Drag (mouse, pen or touch) to orbit, or focus the scene and use the arrow keys. Enter or Space
  makes the sun wink. **Spin** turns the island on its own (off by default with reduced motion),
  and **Reset view** returns to the opening view.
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
It covers: drag to orbit (mouse and emulated touch), the pitch limit, Spin and Reset view, tap and
click on the sun, the keyboard path, resize, reduced motion, first screen and overflow at 320 and
390, and the page inside sandboxed iframes. Playwright is not a project dependency: install it
outside the repository and point `IMD_PLAYWRIGHT` at its `index.mjs`.

## Results recorded for this build

Run on the final source, 2026-12-03 (details in [VALIDATION.md](VALIDATION.md)):

| Command | Result |
| --- | --- |
| `npm run build` (runs `tsc --noEmit` then `vite build`) | passed, no type errors; `dist/index.html`, one CSS and one JS asset |
| `npm run typecheck` | passed |
| `node tests/interactions.mjs` (Playwright, Chromium) | 51/51 checks passed |
| `node .imd/reads/skills/design-critic/scripts/taste.mjs --out test/scratch/taste` | 16/16 checks passed |

Limitations: checked in Chromium only. WebKit/Safari, Firefox, a screen reader, native browser
zoom and physical touch devices were not tested. After an emulated touch drag, an emulated tap on
a button fired no click in headless Chromium, so the test presses Reset with a click there (see
VALIDATION.md, finding 5).

## Files

- `src/App.tsx`: page frame (name, stage)
- `src/Scene.tsx`: the canvas, drag, keyboard, spin, wink, and the hint and buttons
- `src/island.ts`: terrain, lighting, ray-marched character renderer, sun and clouds (pure, no DOM)
- `src/face.ts`: the smiley's two ASCII states
- `src/styles.css`: tokens and all styles
- `DESIGN.md`: design system of the final source; `VALIDATION.md`: review and check record
