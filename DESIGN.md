# DESIGN: changeme, ASCII island

Taken from the final source: `src/styles.css`, `src/Scene.tsx`, `src/island.ts`, `src/face.ts`,
`index.html`. Rendered states were checked in Chromium screenshots at 320, 390, 900 and 1440 wide
(see VALIDATION.md).

## Overview

One full-viewport page that runs inside the changeme host's sandboxed iframe. A 3D island drawn
in bold monospace characters sits on a round slab of sea. You drag it to orbit, and an ASCII
smiley hangs in the sky as the sun, with no box around it. There is no headline (the wish asks for
none). The type is the ASCII art itself. The look follows the fivewords reference: one flat
colour field, black ink, white paper, 2px black lines, monospace type, with light blue `#BFE3FF`
where the reference has yellow.

Hierarchy, top to bottom: the name at the top left, the scene filling everything between, then
one row with the direction ("Drag to orbit. Tap the sun.") and the two scene buttons. The page is
exactly one viewport tall and never scrolls. These system-wide rules hold: flat surfaces, one
family, black ink, controls drawn as white boxes with a 2px black line. The scene's arrangement
(sun top right, island low) is specific to this page.

## Colors

Defined in `src/styles.css` `:root`. Primitives are named by hue. Components and the canvas use
only the semantic roles. The canvas reads `--color-ink`, `--color-sea` and `--color-cloud` at
draw time (`readInks` in `src/Scene.tsx`), so the art and the page share one palette.

| Token | Value | Use |
| --- | --- | --- |
| `--color-bg` | `--blue-200` `#bfe3ff` | page and sky |
| `--color-surface` | `--white` `#ffffff` | button fill |
| `--color-text` | `--black` `#000000` | all text |
| `--color-border` | `--black` | 2px lines on buttons |
| `--color-accent-solid` / `--color-on-accent` | black / white | a pressed toggle (`.btn[aria-pressed="true"]`) |
| `--color-focus` | black | 2px focus outline |
| `--color-selection-bg` / `--color-selection-text` | black / `#bfe3ff` | `::selection` |
| `--color-ink` | black | island, palms and the smiley sun on the canvas |
| `--color-sea` | `--blue-800` `#0f4c81` | waves, rim and side of the sea slab |
| `--color-cloud` | white | clouds |
| `--color-text-muted` | `--slate-700` `#33475b` | defined, unused on this page |

The canvas colours are decoration, and their contrast was not measured. The probe measured all
real text as passing 4.5:1 (VALIDATION.md).

## Typography

- Family: `--font`, i.e. `ui-monospace, "SFMono-Regular", Menlo, Consolas, "Liberation Mono", "DejaVu Sans Mono", monospace`.
  System fonts only, nothing is bundled. The rendered face differs by OS. The canvas uses the same
  family, read from the canvas element's computed `font-family`.
- Weight: `--weight-bold` (700) for everything visible: name, hint, buttons, canvas characters.
  `--weight-regular` (400) is defined but only body default.
- Sizes: `--fs-logo` 1.25rem (the name, which is the page's only `h1`), `--fs-body` 1rem (hint,
  buttons). The probe counted two sizes per width.
- The canvas character size is computed, not a token: `round(clamp(10, min(width/36, height/30), 17))`
  px, line cell `round(size × 1.18)`. That is 11px on a 390-wide phone and 17px at 1440 wide.
- `.logo` letter-spacing `-0.02em`. The hint uses `text-wrap: pretty`.

## Layout

- `.page`: grid `auto minmax(0, 1fr)`, `block-size: 100dvh` (100vh fallback), `min-block-size: 30rem`.
- `.stage`: grid `minmax(0, 1fr) auto`, holding the scene, then `.controls`.
- `.scene` is a positioned box. `.scene-canvas` is absolutely positioned at `inset: 0`, and a
  `ResizeObserver` refits the character grid (whole cells, centred) whenever the box changes.
- `.controls`: flex, wrap, `space-between`, gap `--space-3` × `--space-5`. On a phone the hint sits
  above the buttons. From 48rem the hint is on the left and the buttons on the right.
- Spacing scale `--space-1..6` = 4, 8, 12, 16, 24, 40px. `--gutter` is 16px, and 40px from 48rem.
- Scene framing (`renderFrame` in `src/island.ts`): wide boxes fit the whole sea
  (`focal = min(W×1.2, H×1.45)`). Tall boxes zoom until the island spans the width
  (`min(W×1.8, H×1.0)`). A lens shift (`0.12H` wide, `0.1H` tall) keeps the island low and the sky
  open for the sun.

## Elevation & Depth

Flat. There are no shadows. Depth lives only inside the art: a heightmap is ray-marched per
character cell and shaded by sunlight with cast shadows. Sky elements (sun, clouds) are drawn only
into empty cells, so the island always stands in front of them.

## Shapes

Square corners everywhere (`border-radius: 0`). The only line is `--line` (2px solid black) on
buttons. The favicon is the one rounded shape (12px radius on its blue tile).

## Components

**Scene** (`src/Scene.tsx`, renderer `src/island.ts`): a `<canvas role="img" tabindex="0">` with a
live `aria-label` ("An island drawn in ASCII characters, seen facing north; the smiley sun is
ahead."). States:
- Drag (mouse, pen, touch; `touch-action: none`): horizontal turns the island
  (0.009 rad/px), vertical tips the view, and pitch is clamped to 0.14–1.0 rad. Movements under 5px
  count as a tap. A drag stops the spin. Cursor `grab`, then `grabbing` while dragging, then
  `pointer` over the sun.
- Tap or click the sun's face: it winks for 1.4s (`FACE_WINK` in `src/face.ts`).
- Keyboard while focused: arrows orbit (π/16 yaw, 0.08 pitch) and Enter or Space winks. The hint
  text switches to "Arrow keys orbit. Enter makes the sun wink." while the canvas has keyboard
  focus. Each key turn is announced in a polite `role="status"` region.
- Spin: 0.22 rad/s and rolling waves. It is on by default and off when `prefers-reduced-motion: reduce`.
- Data attributes for tests: `data-yaw`, `data-pitch`, `data-winking`, `data-sun` (face rect in CSS px), `data-grabbing`.

**Button** (`.btn` in `src/styles.css`): white fill, 2px black line, 1rem bold, min height 44px,
padding 8 × 16px. Hover (hover-capable pointers only) fills it with the page blue. Press scales
it to 0.96 with a 0.12s ease-out transition on named properties. Reduced motion removes both. The
toggle variant uses `aria-pressed`, and pressed means a solid black fill with white text. The
label stays the same ("Spin"), so the state is carried by the fill and by `aria-pressed`.

**Sun art** (`sunArt` in `src/island.ts`): the `src/face.ts` smiley plus rays that alternate
between short and long while spinning. Only the face rect (`SUN_FACE_OFFSET`, `SUN_FACE_SIZE`)
is a tap target.

## Do's and Don'ts

- Do keep wallet, signing, key and password UI out of this page. It belongs to the changeme bar.
- Do add colours as a primitive and a semantic role in `:root`. Let the canvas read roles, never hex.
- Do keep the page at one viewport with no scroll. New controls go in `.controls` next to the hint
  that explains them.
- Don't add a visible headline or a second font. Don't put a box or card around the sun.
- Don't use `transition: all`. Any new motion must stop under `prefers-reduced-motion`.
- Recipe for another page: reuse `.page` / `.top` / `.logo`, put the content in `.stage`, use
  `.btn` for actions (and `aria-pressed` for toggles), and keep text at `--fs-body`.
