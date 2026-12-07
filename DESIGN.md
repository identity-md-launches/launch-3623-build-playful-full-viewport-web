# DESIGN: changeme, ASCII island with leaping dolphins

Taken from the final source: `src/styles.css`, `src/Scene.tsx`, `src/island.ts`, `src/face.ts`,
`src/App.tsx`, `index.html`. Rendered states were checked in Chromium screenshots at 320, 390, 900
and 1440 wide, and 1200×630 for the share image (see VALIDATION.md).

## Overview

One full-viewport page that runs inside the changeme host's sandboxed iframe, under the separate
changeme bar and chat panel. A 3D island drawn in bold monospace characters sits on a round slab of
sea, with an ASCII smiley hanging in the sky as the sun. The island is in colour: a sandy beach, two
tones of green hills, clay-coloured volcano slopes and a red crater of bubbling lava, with grey
smoke puffs rising from it. Each land character sits on a solid colour tile, so the island reads
as one bright shape against the light blue sky. The sea, the clouds and the sun stay line art.

A pod of three ASCII dolphins swims laps of the sea between the shore and the rim of the slab.
Each one shows as a dorsal fin with a white wake while it swims, leaps out of the water on its own
rhythm (with splashes where it leaves and re-enters the sea), and leaps when tapped. In the air a
dolphin is a filled grey-blue silhouette with navy characters (tail flukes, swept-back fin, eye,
beak), cut out from whatever is behind it by a one-cell clear margin, so it reads even when it
crosses the island. The opening frame (and the reduced-motion view, and the share image) catches
one dolphin at the top of its leap in the sea in front of the island.

The page shows nothing else. The current wish removed the visible `changeme` title, the
"Drag to orbit. Tap the sun." line and the Spin / Reset view buttons, so the canvas fills the whole
viewport. The look follows the fivewords reference: one flat colour field, bold monospace type and
black ink, with light blue `#BFE3FF` where the reference has yellow.

System-wide rules: flat surfaces, one family, solid colour tiles only on the island and the dolphins. The scene's arrangement
(sun top right, island low and centred) is specific to this page.

## Colors

Defined in `src/styles.css` `:root`. Primitives are named by hue. The page and the canvas use only
the semantic roles: the canvas reads them at measure time (`readPalette` in `src/Scene.tsx`), so the
art and the page share one palette.

Page:

| Token | Value | Use |
| --- | --- | --- |
| `--color-bg` | `--blue-200` `#bfe3ff` | page and sky |
| `--color-text` | `--black` `#000000` | body text colour (no visible text on this page) |
| `--color-focus` | black | 2px focus outline on the canvas |
| `--color-selection-bg` / `--color-selection-text` | black / `#bfe3ff` | `::selection` |

Canvas, line art:

| Token | Value | Use |
| --- | --- | --- |
| `--color-ink` | black | the smiley sun |
| `--color-sea` | `--blue-800` `#0f4c81` | deep waves, rim and side of the sea slab |
| `--color-lagoon` | `--teal-700` `#00707f` | shallow water around the shore |
| `--color-cloud` | `--white` | clouds |
| `--color-smoke` | `--slate-500` `#5d6f80` | volcano smoke |
| `--color-frond` / `--color-trunk` | `--green-700` `#0d7a32` / `--brown-700` `#7a4318` | palm leaves / palm trunks |
| `--color-splash` | `--white` `#ffffff` | dolphin wakes (`~`) and splashes |

Canvas, dolphins (`TILE.dolphin`, `INK.dolphin`):

| Token | Value | Use |
| --- | --- | --- |
| `--color-dolphin` | `--dolphin-300` `#8fb0d6` | body tile behind every dolphin character except the wake |
| `--color-dolphin-ink` | `--navy-900` `#0b2340` | dolphin characters |

Canvas, island bands. Each band has a lit tile, a shaded tile (sunlight under `SHADE_BELOW`, 0.38)
and one ink for its characters:

| Band | Lit tile | Shaded tile | Ink | Where (`src/island.ts`) |
| --- | --- | --- | --- | --- |
| Sand | `--color-sand` `#ffe9a8` | `--color-sand-shade` `#f5c45e` | `--color-sand-ink` `#7a4b00` | height under `BEACH_TOP` (0.05) |
| Grass | `--color-grass` `#7ddc6c` | `--color-grass-shade` `#3fae55` | `--color-grass-ink` `#0b4d22` | between beach and `ROCK_LINE` |
| Rock | `--color-rock` `#e3a37c` | `--color-rock-shade` `#b56b45` | `--color-rock-ink` `#3f1d0b` | above `ROCK_LINE` (0.5) |
| Lava | `--color-lava` `#ff4f2e` | (one tile) | `--color-lava-ink` `#ffd84a` | within `CRATER_RADIUS` (0.2) of the crater and above `LAVA_LINE` (0.6) |

The island colours are decorative art and carry no information on their own. Text contrast was
measured by the probe only for DOM text; canvas pairs were not measured (VALIDATION.md).

## Typography

- One family, `--font`: `ui-monospace, "SFMono-Regular", Menlo, Consolas, "Liberation Mono",
  "DejaVu Sans Mono", monospace`. System fonts only; nothing is downloaded.
- The page has no visible DOM text. `--fs-body` (1rem, line-height 1.5) styles the screen-reader
  heading and descriptions.
- The canvas draws every character at weight 700. Its size is set per box in `src/Scene.tsx`
  (`measure`): `round(clamp(10, min(w / 36, h / 30), 17))` px, with cells `size × 1.18` tall and
  one `M` advance wide, so the grid always holds whole cells.

## Layout

- `.page` (`src/styles.css`) is a one-cell grid exactly one viewport tall (`100dvh`, at least
  `18rem`). It never scrolls.
- `.scene` fills it; `.scene-canvas` is absolutely positioned to the box. A `ResizeObserver`
  refits the character grid and the canvas backing store (up to 2× device pixels) on any resize.
- Composition (`renderFrame` in `src/island.ts`): wide boxes fit the whole sea
  (`focal = min(W × 1.2, H × 1.45)`); tall boxes zoom until the island spans nearly the width
  (`min(W × 2.3, H × 1.05)`). The view is shifted down by 0.12H (wide) or 0.1H (tall) so the sun
  owns the top. The sky's horizontal spread tightens on narrow screens
  (`spread = min(W × 0.62, (W/2 − sunWidth/2 − one cell) / 0.4)`) so the whole sun, rays included,
  fits the opening view at 320 and 390.
- Dolphins (`DOLPHINS` in `src/island.ts`) swim at radius 1.47 to 1.58 world units (the island's
  shore is about 1.1, the sea's rim 1.7), so they stay in open water at every width. Two start in
  front of the island, close to the opening view, so on a 320 or 390 screen (where the zoomed
  island fills the width) they are on the first screen; the third laps the other way round the back.
  Their art is in cells, so they scale with the type.
- No breakpoints are needed: everything scales from the box size.

## Elevation & Depth

Flat. No shadows, borders or overlays on the page. Depth lives inside the art: cast shadows and
side lighting pick the character from the ramp `:;=+*#%@` and choose the shaded tile, the sea slab
has a drawn side, and palms and dolphins are hidden behind hills by a depth test. Dolphins are
drawn far to near, so a nearer one overlaps a farther one.

## Shapes

No radii or borders. The only shape language is the character cell: tiles are whole cells,
snapped to whole pixels so neighbouring tiles leave no seams.

## Components

- **Scene** (`src/Scene.tsx`): the canvas, `role="img"`, focusable, with a live `aria-label`
  naming the island's colours, the facing direction and where the sun is.
  - Drift: spins on arrival (`data-spinning="true"`) unless reduced motion is set.
  - Drag (mouse, pen, touch) orbits and stops the drift for the rest of the visit; the cursor shows
    grab / grabbing; pitch is clamped (`PITCH_MIN` 0.14 to `PITCH_MAX` 1.0).
  - Sea life: waves, lava, smoke and dolphins move on their own clock (`data-time`), separate from
    the drift, so the dolphins keep swimming after a drag stops the island turning. Off with
    reduced motion.
  - Tap or click a dolphin (its box plus one cell of slack): it leaps (`LEAP_SECONDS` 1.7, arc
    height `LEAP_HEIGHT` 0.5) unless it is already in the air. This works with reduced motion too:
    the loop runs for the length of the asked-for leap and then stops. The cursor turns to a
    pointer over dolphins and the sun.
  - Unasked leaps: each dolphin leaps every 7.5 to 10.5 s (`every`), staggered by `offset`.
  - Tap or click the sun: it winks for 1.4s (`data-winking`).
  - Double-tap or double-click off the sun (`DOUBLE_TAP_MS` 450): back to the opening view, drifting
    again unless reduced motion is set.
  - Keys on focus: arrows orbit (and stop the drift), Enter/Space wink, D sends the nearest
    swimming dolphin leaping, P pauses or restarts all motion (`data-paused`), Escape/Home reset.
    Key turns, leaps, pauses and resets are announced in a polite status region.
  - Focus: 2px black outline, inset 6px (`.scene-canvas:focus-visible`).
  - Its directions live in a screen-reader description (`aria-describedby`), since the wish removed
    the visible hint.
- **Renderer** (`src/island.ts`): pure functions, no DOM. `renderFrame` returns per-cell `chars`,
  `ink` (character colour) and `tile` (background block); `INK` and `TILE` list the roles.
- **Dolphin** (`src/island.ts`): four right-facing poses written as raw strings (swim, rise,
  top, dive; the pose follows the leap phase: under 0.36 rise, over 0.64 dive), mirrored for
  left-facing by `mirror()`. The facing follows the dolphin's direction across the screen. Splash
  art (`SPLASH`) shows in the first and last fifth of a leap. `renderFrame` returns each drawn
  dolphin's cell box in `Frame.dolphins`, used for hit tests and exposed as `data-dolphins`.
- **Smiley** (`src/face.ts`): two same-sized ASCII states, so a wink changes no layout.
- **`.sr-only`** (`src/styles.css`): the 1px clip pattern, used for the heading, description and
  status.

## Do's and Don'ts

- Do add colours as a primitive plus a semantic role in `:root`, then read the role in
  `readPalette`. Don't hard-code colours in the canvas code.
- Do keep the island and the dolphins the only tiled things; the sea, sky and sun stay line art so
  they stand out.
- Do keep a new zone's ink darker than its tile, and give it both a lit and a shaded tile.
- Don't add visible text or buttons to this page: the current wish removed them. Put directions in
  the screen-reader description instead.
- Don't add wallet, signing, key or password UI: that belongs to the changeme bar.
- Recipe for another scene element: add an `INK` (and, if it needs a block, a `TILE`) in
  `src/island.ts`, write it into `ink`/`tile` in `renderFrame`, add its token in `src/styles.css`
  and read it in `readPalette`, then add it to `INK_ORDER` in the right draw position.
