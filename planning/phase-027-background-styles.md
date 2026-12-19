# Phase 027 – Background styles

## Scope
The landscapes behind the table (phase 011) exist in one style only, and their brightness is fixed.

- **Four more styles** of the backgrounds in the deck colours: woodblock print, pixel art, old map, stained glass.
- **Brightness:** a slider in the settings for all backgrounds.

Out of scope: painted pictures, uploading an own picture, a different style per half of the table.

## Decisions
- **Own drawings in code (owner):** no image files, no licence questions, every combination of colours. The owner saw drafts of all four styles with all colours first and chose to build all of them.
- **One entry per style** in the existing setting *Backgrounds*; *Landscapes* stays the default.
- **Structure:** `components/art/`, one component per style. Stained glass and pixel art draw the same landscape (`landscape` in `shapes.ts`); woodblock print and map have their own drawings. "Random" details use fixed seeds, so a picture never changes between two renders.
- **Colours:** own variables `--color-art-…` and `--color-map-…` in `theme.css` (brighter than the `--color-scene-…` ones); shades in between are mixed by the browser with `color-mix`.
- **Brightness:** scales the shade over the picture. 50 % = the look so far, 100 % = no shade, below 50 % an even dark layer is added.
- **Speed:** the drawings have up to about 1000 shapes, so they are memoized and lie on a browser layer of their own.
- **Protocol:** unchanged.

## Work packages
- [x] Web: the four styles, setting, texts in `i18n/de.json` and `en.json`, colours via `theme.css`, Vitest
- [x] Web: brightness slider
- [x] `CHANGELOG.md`, README, `docs/playing.md`
- [x] Checked in a real browser
- [x] Playwright smoke test still green
- [x] README screenshots checked, renewed if outdated (`CLAUDE.md` section 9)

## Status log
- 2026-12-19: Phase created, styles and slider implemented. Checked against the AI in a real browser (1600×900, blue-red against green) with all four styles and brightness 0, 50 and 100 %: no console errors, no slow frames (20 ms at most). Found and fixed there: the small zone labels were unreadable at 100 % (now with a dark edge), the boat of the woodblock print stood in front of the volcano. Full check and smoke test green. Screenshots current: the default style and brightness look as before.

## Open items
- None.
