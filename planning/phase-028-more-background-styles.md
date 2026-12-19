# Phase 028 – More background styles

## Scope
Phase 027 brought four drawn styles; the owner wants three more. With them the setting has eleven entries, too many for a plain list without pictures.

- **Three more styles** of the backgrounds in the deck colours: star chart, paper cut, illuminated manuscript.
- **Preview picker:** small pictures with names instead of the list in the settings.
- **Mana symbols in every style** (owner, added during the phase): *Large mana symbols* and *Mana symbol pattern* drawn in each style, not only in the plain one.

Out of scope: changes to the existing styles, uploading an own picture, a different style per half of the table.

## Decisions
- **Same structure as phase 027:** one component per style in `components/art/`, drawn as SVG in code, no image files, colours only via `theme.css`, "random" only with fixed seeds. *Landscapes* stays the default.
- **Drafts first (owner):** all three styles and the picker are drawn on a comparison page outside the repo; the owner chooses before anything goes into the client.
- **Motif and style are two settings (owner):** landscape, large mana symbols or pattern × eight styles, instead of more than 20 entries in one list. *Landscapes* is now called *Plain*; with the motif *Landscape* it stays the default. The old saved values `symbols` and `pattern` are still understood.
- **Star chart with large symbols (owner):** keeps its constellations, so blue is a wave, not a drop.
- **Previews (owner):** in the own deck's colours, blue-red outside a game. They are drawn one after the other once the popup is open.
- **Shadows of the paper cut:** several wide, faint strokes instead of SVG filters, which are slow on large areas.
- **Frame of the manuscript:** placed in percent of the real width, so it is never cut off and every colour gets the same share.
- **Small labels:** on the manuscript and on mana signs they get a dark plate.
- **Protocol:** unchanged.

## Work packages
- [x] Drafts of the styles and the picker, chosen by the owner
- [x] Web: the chosen styles, texts in `i18n/de.json` and `en.json`, colours via `theme.css`, Vitest
- [x] Web: preview picker, usable by keyboard, does not delay opening the settings
- [x] Checked in a real browser: each new style at brightness 0, 50 and 100 %
- [x] Mana symbols in every style: drafts chosen, built in, tested
- [x] Playwright smoke test still green
- [x] `CHANGELOG.md`, `docs/playing.md`
- [x] README screenshots checked, renewed if outdated (`CLAUDE.md` section 9)

## Status log
- 2026-12-19: Phase created. Drafts of the three styles and the picker drawn on a comparison page in the scratchpad and checked with no colour, every single colour and combinations up to five. The owner found that the manuscript's frame lost the middle colour of a deck on narrow halves; the shares now follow the real width.
- 2026-12-19: The owner chose all three styles and previews in the own deck's colours; built in. Checked in a real browser (1600×900, vs AI) at brightness 0, 50 and 100 %: no console errors, frames of 21 ms at most, settings open after 18 ms, previews complete after 0.4 s. Found and fixed there: the small labels were unreadable on the bright manuscript (now on a dark plate). Full check and smoke test green.
- 2026-12-19: Drafts of the mana symbols in all styles drawn on a second comparison page, with motif and style as two separate settings.
- 2026-12-19: The owner chose the mana symbols as drafted, motif and style separate; built in. Checked in a real browser (1600×900, vs AI): both symbol motifs in all eight styles at brightness 0, 50 and 100 %, no console errors, frames of 25 ms at most. Found and fixed there: small labels were hard to read on bright signs. Full check and smoke test green. Screenshots current: they show the default background, which looks as before, and none shows the settings.

## Open items
- None.
