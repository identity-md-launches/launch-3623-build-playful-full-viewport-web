# DESIGN: changeme, ASCII island with islanders and leaping dolphins

Taken from the final source: `src/styles.css`, `src/Scene.tsx`, `src/island.ts`, `src/critters.ts`,
`src/face.ts`, `src/App.tsx`, `index.html`. Rendered states were checked in Chromium screenshots at
320, 390 and 1440 wide, and 1200×630 for the share image (see VALIDATION.md).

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

Three little islanders, Pip (pink), Bo (violet) and Tiko (orange), live on the island. Each is a
3×3 block of its own colour with a black stick figure on it (one row with arms out and a white wake
while swimming), like a sticker, so it reads at the smallest type. They walk, hop and swim about on
their own; a "click me" (or "tap me" on touch screens) tag points at Pip until the visitor first
takes hold of one, and whenever the canvas has visible keyboard focus with nobody held the same tag
reads "Press C to play". Clicking an islander takes hold of it: a white name tag with a `v` pointer marks
it, the island stops drifting, and the arrow keys walk it round the island and swim it through the
sea under real physics (`src/critters.ts`: gravity, slopes, friction, buoyancy, water drag, a
bouncy rim, bumping and lava that bounces you out).

The earlier wish removed the visible `changeme` title, hint line and buttons, so before anything is
held the canvas is the whole page. The only DOM chrome is the move pad, shown only while an
islander is held. The look follows the fivewords reference: one flat colour field, bold monospace type and
black ink, with light blue `#BFE3FF` where the reference has yellow.

System-wide rules: flat surfaces, one family, solid colour tiles only on the island, the dolphins,
the islanders and their tags. The scene's arrangement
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

Canvas, islanders (`TILE.figure1` to `figure3`, `TILE.tag`, `INK.figure`; the token per islander is
`ISLANDERS[i].tile` in `src/critters.ts`):

| Token | Value | Use |
| --- | --- | --- |
| `--color-critter-1` | `--pink-300` `#ff9ecf` | Pip's block |
| `--color-critter-2` | `--violet-300` `#c4adff` | Bo's block |
| `--color-critter-3` | `--orange-300` `#ffb057` | Tiko's block |
| `--color-figure-ink` | black | every islander glyph, tag text and the tag pointer `v` |
| `--color-tag` | `--white` | name tag and "click me" tag behind black text |
| `--color-splash` | white | a swimmer's wake (`~` either side) and splashes |

Move pad (DOM):

| Token | Value | Use |
| --- | --- | --- |
| `--color-pad` | white | pad surface |
| `--color-key` | `--blue-200` `#bfe3ff` | key fill at rest |
| `--color-key-hover` | white | key fill on hover (hover-capable pointers only) and while pressed |
| `--color-line` | black | 2px pad and key borders |
| `--color-text` | black | pad note and key labels |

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
- Before an islander is held the page has no visible DOM text. `--fs-body` (1rem, line-height 1.5)
  styles the screen-reader heading and descriptions.
- Move pad: `--fs-small` (0.875rem, line-height 1.4) for the note and the Jump / Let go labels,
  weight 700. The note names the islander in `<strong>`; with a fine pointer it reads "**Pip** is
  walking. Arrow keys move, Space jumps."; with a coarse pointer (`(pointer: coarse)`) "**Pip** is
  on land. Hold an arrow to move." or "**Pip** is in the water." (otherwise "is in the air." /
  "is bouncing off the lava."). `--fs-arrow` (1.25rem) for the arrow glyphs `↑ ← ↓ →`. Three sizes in all.
- The canvas draws every character at weight 700. Its size is set per box in `src/Scene.tsx`
  (`measure`): `round(clamp(10, min(w / 36, h / 30), 17))` px, with cells `size × 1.18` tall and
  one `M` advance wide, so the grid always holds whole cells.

## Layout

- `.page` (`src/styles.css`) is a one-cell grid exactly one viewport tall (`100dvh`, at least
  `18rem`). It never scrolls.
- `.scene` fills it and is a two-row grid (`minmax(0, 1fr) auto`). Row 1 is `.stage`, which holds
  `.scene-canvas` absolutely positioned to its box; row 2 is the move pad while an islander is held
  and empty (0 tall) otherwise, so the pad never covers the playfield. A `ResizeObserver` on
  `.stage` refits the character grid and the canvas backing store (up to 2× device pixels) whenever
  the stage changes size, including when the pad row appears or goes.
- Composition (`renderFrame` in `src/island.ts`): wide boxes fit the whole sea
  (`focal = min(W × 1.2, H × 1.45)`); tall boxes zoom until the island spans nearly the width
  (`min(W × 2.3, H × 1.05)`). The view is shifted down by 0.12H (wide) or 0.1H (tall) so the sun
  owns the top. The sky's horizontal spread tightens on narrow screens
  (`spread = min(W × 0.62, (W/2 − sunWidth/2 − one cell) / 0.4)`) so the whole sun, rays included,
  fits the opening view at 320 and 390.
- While an islander is held (`View.fit`), `renderFrame` zooms out only as far as needed so the sea's
  rim (at the surface and at the foot of the slab) and the volcano top fit inside the stage with a
  sprite's margin: 3 cells at each side, 5 rows above (figure plus tag), 1 row below. It keeps the
  opening lens shift when that already fits. The fit depends on pitch only, so turning the island
  does not zoom. With nobody held the opening composition is unchanged.
- Dolphins (`DOLPHINS` in `src/island.ts`) swim at radius 1.47 to 1.58 world units (the island's
  shore is about 1.1, the sea's rim 1.7), so they stay in open water at every width. Two start in
  front of the island, close to the opening view, so on a 320 or 390 screen (where the zoomed
  island fills the width) they are on the first screen; the third laps the other way round the back.
  Their art is in cells, so they scale with the type.
- Islanders start where the opening view sees them (`placeOn` in `src/critters.ts`): Pip on the
  front beach, Bo in the sea to its left, Tiko on the hill to its right, so at 320 and 390 all three
  are on the first screen (tested). They are billboards in cells, so they scale with the type; a
  name tag is clamped inside the screen's columns.
- Move pad (`.pad`): in the scene's bottom row, centred, `min(100% − 2rem, 34rem)` wide, with
  `max(1rem, safe-area inset)` below it. A two-column grid (`minmax(0, 1fr) auto`): the note on the
  left (it wraps), then a 3×2 key grid (`minmax(2.75rem, max-content)` columns, 2.75rem rows, 0.5rem
  gaps): Jump, ↑, Let go / ←, ↓, →. Two keys tall (about 116px plus the 1rem margin) at 390 wide, so
  a 390×400 frame still keeps about 268px of stage above it; at 320 with the longest fine-pointer
  note it grows a little taller as the note wraps.
- No breakpoints are needed: everything scales from the box size.

## Elevation & Depth

Flat. No shadows anywhere. The one overlay is the move pad, marked by a 2px black border (no
shadow) over the scene. Depth lives inside the art: cast shadows and
side lighting pick the character from the ramp `:;=+*#%@` and choose the shaded tile, the sea slab
has a drawn side, and palms and dolphins are hidden behind hills by a depth test. Dolphins are
drawn far to near, so a nearer one overlaps a farther one.

## Shapes

In the canvas the only shape is the character cell: tiles are whole cells, snapped to whole pixels
so neighbouring tiles leave no seams. The move pad's keys have `--radius-key` (0.625rem) and the pad
`--radius-pad` (key radius + its 0.5rem padding), so the corners are concentric. Spacing tokens:
`--space-1` 0.5rem, `--space-2` 0.75rem, `--space-3` 1rem; `--key` 2.75rem (44px targets); `--line` 2px.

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
  - Islanders: click or tap one (its box plus slack up to a 44px target) to take hold of it; again
    to let go. A tag ("tap me", "click me", "Press C to play" or a name) and its `v` pointer are
    hit-tested first, over their painted cells (`Frame.tags`), and pick the islander they label. C takes hold of the next one from the keyboard. While one is held: arrows move it
    relative to the screen (up walks away from you, right walks right), Space jumps, Escape lets go;
    the arrows no longer turn the island, and the island stops drifting so "up" stays put. Changes
    (walking, swimming, a lava bounce) are announced in the status region. `data-critters` and
    `data-selected` expose positions, modes and boxes for tests.
- **Physics** (`src/critters.ts`, no DOM): fixed 1/120 s steps. `stepWorld` adds each frame's time
  to `World.spare` and runs only whole steps, carrying the remainder, so the same elapsed time moves
  an islander the same distance at any refresh rate; after a stall it runs at most 24 steps (0.2 s)
  and drops the rest. Gravity `G` 3.2; a jump is
  `JUMP_SPEED` 1.0 up (rises about 0.16). On land feet follow the heightmap, the slope pulls
  downhill (`SLOPE_PULL` 0.4 G), friction stops a walker who lets go and static friction holds them
  on slopes gentler than `STICK_SLOPE` 0.6; top walking speed is about 0.37 units per second. Ground
  below `WADE` (−0.035) is deep water: buoyancy springs the head to `SURFACE` (−0.012), water drag
  slows them, and a fast fall in makes a splash. Lava kicks them up and out (`LAVA_KICK` 1.35). The
  sea's rim bounces them back with half their speed; islanders bump with a bouncy, equal-mass push.
  Unheld islanders wander to a new seeded-random spot every few seconds (some in the sea) and
  sometimes hop; with reduced motion or P they stand still, but the held one still obeys.
- **Move pad** (`.pad`, `src/Scene.tsx`): a `role="group"` named "Move Pip" (etc.) with the note
  and six native buttons. Arrows act while held (pointer capture, released on up, cancel or lost
  capture) and are named Move away / Move closer / Move left / Move right; from a keyboard, Enter on
  an arrow nudges for 280ms. Pointer presses do not take focus, so the arrow keys keep working;
  Let go hands focus back to the canvas. Hover fills white (`@media (hover: hover)`), pressing fills
  white and, unless reduced motion is set, scales to 0.96 over 150ms ease-out
  (`transition-property: scale, background-color`).
- **Renderer** (`src/island.ts`): pure functions, no DOM. `renderFrame` returns per-cell `chars`,
  `ink` (character colour) and `tile` (background block); `INK` and `TILE` list the roles. Only
  land (a separate `land` depth buffer) can hide an islander or its splash: the sea surface and the
  slab's edge never do, so a swimmer at the rim stays drawn.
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
- Do keep the island, dolphins and islanders (and their tags) the only tiled things; the sea, sky
  and sun stay line art so they stand out.
- Do give a new islander a primitive, a `--color-critter-N` role, an `ISLANDERS` entry and a
  `TILE.figureN`.
- Do keep a new zone's ink darker than its tile, and give it both a lit and a shaded tile.
- Don't add visible text or buttons to the page at rest: an earlier wish removed them. The move pad
  is the exception, and only while an islander is held; other directions go in the screen-reader
  description or next to the control they explain.
- Don't add wallet, signing, key or password UI: that belongs to the changeme bar.
- Recipe for another scene element: add an `INK` (and, if it needs a block, a `TILE`) in
  `src/island.ts`, write it into `ink`/`tile` in `renderFrame`, add its token in `src/styles.css`
  and read it in `readPalette`, then add it to `INK_ORDER` in the right draw position.
