# DESIGN.md: changeme, fill the blank

Extracted from the final source: `src/styles.css`, `src/App.tsx`, `src/Smiley.tsx`, `src/Chain.tsx`,
`src/face.ts`, `index.html`, `public/`.

## Overview

A one-screen toy for anyone who opens the changeme page. The visual character follows the fivewords
reference (flat paper, black 2px lines, square corners, monospace everywhere) with light blue
`#BFE3FF` as the ground. The one idea: big bold monospace words around a tilted paper card holding
an ASCII smiley that winks back. Playfulness comes from scale contrast (a 40 to 112px headline next
to 16px body), small rotations (the face card, the added words) and a hard black offset block, not
from extra colours, gradients or motion.

System rules: one family, two weights, black ink on blue or white, colour fill on exactly one
action. Page-specific arrangement: the triptych (headline, face, sentence) is this page's layout, not
a rule for other pages.

## Colors

All in hex, defined in `src/styles.css:3-22`. Components use only the semantic tokens.

| Token | Value | Use |
| --- | --- | --- |
| `--color-bg` | `--blue-200` `#bfe3ff` | page background, button hover fill |
| `--color-surface` | `--white` `#ffffff` | face card, added-word chips, buttons, focused blank |
| `--color-text` | `--black` `#000000` | all primary text, ASCII art |
| `--color-text-muted` | `--slate-700` `#33475b` | lede, face caption, notes |
| `--color-border` | `--black` | every line (`--line: 2px solid`), blank underline (4px) |
| `--color-accent-solid` / `--color-on-accent` | black / white | the one filled button ("Add word"), the offset block behind the face |
| `--color-focus` | black | `:focus-visible` outline, 2px, offset 3px |
| `--color-error` | `--red-700` `#9e0000` | error note text, invalid blank underline |
| `--color-selection-bg` / `--color-selection-text` | black / blue | `::selection` everywhere, including the face's characters |
| `--color-disabled` | slate | disabled button text and dashed border |

Contrast of these pairs, computed from the hex values with the WCAG 2 formula: black on blue 15.65,
slate on blue 7.13, red on blue 6.38, slate on white 9.58, white on black 21. The taste probe also
measured all rendered text at 390 and 1440 as passing 4.5:1.

## Typography

- Family: `--font` = `ui-monospace, "SFMono-Regular", Menlo, Consolas, "Liberation Mono", "DejaVu Sans Mono", monospace`
  (system fonts, nothing bundled). The rendered face depends on the visitor's OS.
- Weights: `--weight-regular` 400 (lede, notes, caption), `--weight-bold` 700 (headline, sentence,
  ASCII art, buttons, label, logo).
- Scale (`src/styles.css:26-30`), five sizes:

| Token | Value | Role | Line-height / tracking |
| --- | --- | --- | --- |
| `--fs-display` | `clamp(2.5rem, 1rem + 6vw, 7rem)` | `h1` | 0.95, -0.05em, `text-wrap: balance` |
| `--fs-face` | `clamp(0.875rem, 5vw, 1.625rem)` | ASCII smiley `pre` | 1.15 |
| `--fs-sentence` | `clamp(1.75rem, 1rem + 2.4vw, 2.75rem)` | sentence words and the blank | 1.2, -0.03em |
| `--fs-body` | `1rem` | body, buttons, label, caption, logo | 1.5 |
| `--fs-meta` | `0.875rem` | notes under the form | 1.5 |

Text is sentence case; the logo `changeme` is the product's own lowercase name. No all-caps, no
tracked labels. Counts use `font-variant-numeric: tabular-nums` (`.count`).

## Layout

- Spacing steps `--space-1..6`: 4, 8, 12, 16, 24, 40px. `--gutter` is 16px, 40px from 48rem.
- `.page`: grid, header row then a stage filling `100dvh` (fallback `100vh`).
- `.stage` mobile first: one column, 24px gap; order headline pair, face, sentence. At 390 x 844 the
  headline, face and the "Add word" button are all on the first screen (button bottom at about 685px).
- From 48rem: 40px gutter and 40px stage gap.
- From 72rem: triptych `minmax(0,1fr) auto minmax(0,1fr)`, vertically centred. Headline left (capped at
  `5ch`, so it stacks one word per line), the face at the true centre, the sentence right (max 30rem).
- Overflow: words use `overflow-wrap: anywhere`; the blank grows with its text up to 25ch and never past
  100%. No horizontal scroll at 320, 390 or 1440 (probe and tests).

## Elevation & Depth

Flat. The only depth is the face's hard offset block: `.face-tilt::before`, solid black, translated
10px 10px, painted under `.face-card`. No `box-shadow` anywhere, no border plus shadow on one surface.

## Shapes

Square corners throughout (`border-radius: 0`). 2px black lines on cards, chips and buttons; a 4px
underline for the blank; dashed border for disabled buttons. Rotations: face `-2deg`, `+2deg` while
winking; added word chips cycle `-2deg`, `1.5deg`, `-0.5deg`.

## Components

**Smiley** (`src/Smiley.tsx`, art in `src/face.ts`). A `figure` with `.face-tilt > .face-card > pre.face-art`
and a caption. Two states, `FACE_OPEN` and `FACE_WINK`, 10 rows of 19 characters each so the swap moves
nothing. Winks while a mouse is over it, for 1.4s after a touch or pen tap, and while any of its
characters are selected. Each row is its own `span`, so swapping the text keeps a selection anchored
on the `pre`. `role="img"` with `aria-label` "ASCII smiley" / "ASCII smiley, winking". The tilt
change transitions `rotate` 0.2s `cubic-bezier(0.2, 0, 0, 1)` only under `prefers-reduced-motion:
no-preference`.

**Select the face** button: selects all the face's characters (`selectAllChildren`), which also makes it
wink. This is the keyboard path to the wink.

**Button** (`.btn`, `.btn-primary`): min 44px tall, 2px line, bold body text. Primary is black fill with
white text, used once ("Add word" or "Start a new sentence"). Hover (only with `hover: hover`) fills
blue; press scales to 0.96; disabled is slate text with a dashed slate border. Transitions name
`background-color, color, scale`.

**Sentence and blank** (`src/Chain.tsx`, rules in `src/words.ts`). Seed words "Today the smiley feels",
then added words as white tilted chips, then the blank: a transparent `input` with a 4px underline,
44px tall, white when focused. Visible label "Your word fills the blank", helper "One word, no spaces.
Words stay in this browser." and a count. No `<form>` submission: "Add word" is a `type="button"`
and Enter in the blank calls the same handler, so adding works in an iframe sandboxed without
`allow-forms`. States:
- empty submit: "Type one word to fill the blank."; spaces: "Use one word, with no spaces."; too long
  or symbols get their own messages. The note is red, the input gets `aria-invalid` and
  `aria-describedby`, focus stays in the blank. Typing clears the error.
- added: the word becomes a chip, the blank clears and keeps focus, a polite `role="status"` region says
  "Added “word”. The blank is ready for the next person."
- "Remove last word" removes one added word; disabled when only seed words remain.
- full (24 added words): the blank is replaced by "The sentence is full." and "Start a new sentence".
- storage blocked (sandboxed iframe without `allow-same-origin`, detected by a write probe): the
  sentence works for the visit and is not kept, and the helper reads "One word, no spaces. Words
  clear when you leave this page."

## Do's and Don'ts

- Do use the semantic tokens in `src/styles.css`; add a role token rather than reusing one by value.
- Do keep one filled black button per view; others are white `.btn`.
- Do keep everything in the one monospace family at 400 or 700, and within the five sizes above.
- Do keep the ASCII rows equal in width across states, and render rows as separate spans.
- Don't add shadows, radii, gradients or a second accent hue; depth is the offset block only.
- Don't put small labels directly above the big sentence or headline; directions sit beside or below
  their control.
- Don't add wallet, signing or password/key fields: wallet actions belong to the changeme bar.

Adding a page: reuse `.page` and `.top`, put content in a `.stage`, headline as `h1` at
`--fs-display` with one muted `.lede` line, actions as `.btn` / `.btn-primary`, paper surfaces with
`--color-surface` and `--line`.
