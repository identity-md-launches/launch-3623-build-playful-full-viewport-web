# changeme: ASCII island with islanders and leaping dolphins

A playful, full-viewport page for changeme. Three little islanders, Pip, Bo and Tiko, walk, hop
and swim about an ASCII island. Click (or tap) one to take hold of it, then steer it with the arrow
keys: it walks over the hills, jumps with Space, swims when it reaches deep water, climbs out onto
the beach, and bounces off the volcano's lava. The physics is real: gravity, slopes that slow you
uphill and slide you down, friction, buoyancy and water drag, a bouncy rim round the sea, and
islanders who bump into each other. On touch screens a move pad (arrows, Jump, Let go) appears
while one is held.

The scene around them: A 3D island drawn in bold ASCII characters floats on
a round slab of sea under a big ASCII smiley sun. The island is in colour: a sandy beach, green
hills, clay volcano slopes and a crater of bubbling red lava with grey smoke rising from it, each
character on a solid colour tile so the island stands out against the light blue sky. A pod of three
ASCII dolphins swims round the island and every so often one leaps out of the water with a splash.
Until an islander is held there is no visible title, hint or button: the scene is the whole page,
and a "click me" tag ("tap me" on touch screens) points at Pip.

- Light blue `#BFE3FF` page, bold monospace type, after the fivewords visual reference.
- Islanders: click or tap one to take hold of it (again to let go); C does the same from the
  keyboard. Arrows move it relative to the screen (up walks away from you), Space jumps, Escape or
  Let go lets go. Holding one stops the island drifting. With reduced motion (or P) the others stand
  still, but the one you hold still moves.
- The island drifts round on arrival (not with reduced motion). Drag it (mouse, pen or touch) to
  orbit; that also stops the drift (the dolphins keep swimming). Tap a dolphin and it leaps. Tap
  the sun and it winks. Double-tap anywhere else to return to
  the opening view. With the scene focused: arrow keys orbit, D makes a dolphin leap, Enter or Space
  winks, P pauses or restarts all motion, Escape resets. Reduced motion keeps everything still
  except a leap you ask for.
- Nothing is stored or sent anywhere. There are no forms and no wallet, signing, key or password fields:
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
node tests/physics.mjs    # headless physics checks for the islanders, no browser needed
IMD_PLAYWRIGHT=/path/to/playwright/index.mjs npm run test:interactions
```

`tests/physics.mjs` bundles `src/critters.ts` with esbuild (installed with Vite) and checks the
jump arc against v²/2g, walking into the sea and swimming back out, buoyancy, the lava bounce, the
splash, the rim bounce, bumping, climbing the volcano and the wanderers' walk, jump and swim.

`tests/interactions.mjs` serves `dist/` under a subpath (`/ipfs/site/`) and drives it in Chromium.
It covers the islanders (all three drawn, still under reduced motion, click to hold with pad,
focus and announcement, ArrowDown walks towards you without turning the island, friction, walking
into the sea to swim, buoyancy, swimming back to land, the Space jump arc, the pad's six 44px
buttons, holding the pad's up arrow, Jump, Escape and Let go handing focus back, C to cycle,
wandering with motion on, and at 320 and 390 by touch: on the first screen, tap to hold, the pad
inside the screen with no scroll, holding the pad's right arrow), then the dolphins (drawn, swimming, leaping on tap and on D, swimming on
after a drag, P pause, still under reduced motion, on the first screen at 320 and 390), no visible
text or buttons, the island's colours, the drift, drag to orbit (mouse and
emulated touch), the pitch limit, double-tap and Escape reset, tap and click on the sun, the
keyboard path, resize, reduced motion, first screen and overflow at 320 and 390, and the page
inside sandboxed iframes. Playwright is not a project dependency: install it
outside the repository and point `IMD_PLAYWRIGHT` at its `index.mjs`.

## Results recorded for this build

Run on the final source, 2026-12-14 (details in [VALIDATION.md](VALIDATION.md)):

| Command | Result |
| --- | --- |
| `npm ci` | installed from the lockfile (no dependency changes) |
| `npm run typecheck` | passed, exit 0 |
| `npm run build` (runs `tsc --noEmit` then `vite build`) | passed; `dist/index.html` 1.45 kB, CSS 4.27 kB, JS 171.81 kB, `favicon.svg`, `og.png` |
| `node tests/physics.mjs` | 14/14 checks passed |
| `node tests/interactions.mjs` (Playwright 1.65, Chromium headless shell) | 111/111 checks passed |
| `node .imd/reads/skills/design-critic/scripts/taste.mjs --out test/scratch/taste` | 16/16 checks passed (measures the page at rest, before the pad appears) |

Limitations: checked in Chromium only. WebKit/Safari, Firefox, a screen reader, native browser
zoom and physical touch devices were not tested (touch was emulated). The camera does not follow
a held islander, so one walked round the back of the island can be hidden by it until you turn the
view (drag) or let go and use the arrows. There is no visible pause control: P (or the
reduced-motion setting) stops the scene's own motion.

## Files

- `src/App.tsx`: page frame (screen-reader heading, scene)
- `src/Scene.tsx`: the canvas, islander selection, keys and move pad, colour tiles, animation loop, drag, keyboard, drift, dolphin taps,
  pause, wink, reset and the screen-reader description
- `src/critters.ts`: the islanders' physics, wandering, poses and start places (pure, no DOM)
- `src/island.ts`: terrain, lighting, colour bands, ray-marched character renderer, palms, smoke,
  dolphins (paths, leaps, poses, splashes), sun and clouds (pure, no DOM)
- `src/face.ts`: the smiley's two ASCII states
- `src/styles.css`: tokens and all styles
- `DESIGN.md`: design system of the final source; `VALIDATION.md`: review and check record
