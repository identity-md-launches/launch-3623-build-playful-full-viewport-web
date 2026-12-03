# changeme: fill the blank

A playful, full-viewport single page for changeme. A huge ASCII smiley sits in the centre of the
screen and winks when you point at it, tap it, or select its characters. Beside it, a sentence ends
in a blank: type one word, add it, and a fresh blank appears for the next person.

- Light blue `#BFE3FF` page, black ink, white paper, 2px black lines and monospace type, after the
  fivewords visual reference.
- Words are kept in this browser's `localStorage` only (key `changeme.blank.v1`). Nothing is sent
  anywhere and no other visitor sees them; the page says so next to the blank. Where the host's
  sandbox blocks storage, the page says words clear when you leave instead.
- Adding a word does not use form submission, so it works in an iframe sandboxed with only
  `allow-scripts` (the tests embed the export that way).
- No wallet, signing or credential fields. Wallet interaction belongs to the separate changeme bar.

The committed `dist/` is the static export. It uses relative URLs (`base: "./"`), so it works from an
IPFS gateway subpath or an ENS name.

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

Commit the refreshed `dist/` with the source: the publisher serves the committed export and does not
rebuild. `public/favicon.svg` and `public/og.png` are copied into `dist/` as-is.

## Check

```sh
npm run typecheck
IMD_PLAYWRIGHT=/path/to/playwright/index.mjs npm run test:interactions
```

`tests/interactions.mjs` serves `dist/` under a subpath (`/ipfs/site/`) and drives it in Chromium:
wink on hover, tap and selection, "Select the face", the blank's validation, adding and removing
words, persistence across reload, the full-sentence state, keyboard order, reduced motion, first
screen and overflow at 320 and 390 wide. Playwright is not a project dependency; install it outside
the repository and point `IMD_PLAYWRIGHT` at its `index.mjs`.

## Results recorded for this build

Run on the final source, 2026-12-03 (details in [VALIDATION.md](VALIDATION.md)):

| Command | Result |
| --- | --- |
| `npm run build` (runs `tsc --noEmit` then `vite build`) | passed, no type errors; `dist/index.html`, one CSS and one JS asset |
| `npm run typecheck` | passed |
| `node tests/interactions.mjs` (Playwright 1.64.1, Chromium) | 36/36 checks passed, including adding words by button and Enter inside iframes sandboxed `allow-scripts`, `allow-scripts allow-same-origin` and `allow-scripts allow-forms` |
| `node .imd/reads/skills/design-critic/scripts/taste.mjs --out test/scratch/taste` | 16/16 checks passed |

Limitations: checked in Chromium only. WebKit/Safari, Firefox, a screen reader, native browser zoom
and physical touch devices were not tested.

## Files

- `src/App.tsx` page frame; `src/Smiley.tsx` the winking face; `src/face.ts` its two ASCII states
- `src/Chain.tsx` the sentence, the blank and its controls; `src/words.ts` validation and storage rules
- `src/styles.css` tokens and all styles
- `DESIGN.md` design system of the final source; `VALIDATION.md` review and check record
