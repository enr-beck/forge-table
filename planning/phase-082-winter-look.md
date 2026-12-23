# Phase 082 – Winter look by date

## Scope
The client looks the same all year. In winter it now shows snow, over Christmas a garland, at the turn of the year fireworks, and all by itself.

- **Season by date** (`apps/web/src/game/season.ts`): winter December to February, Christmas 1 to 26 December, New Year 31 December and 1 January.
- **Drawings** (`components/Season.tsx`, `FirSnow.tsx`): snowfall, snow on the plain landscapes and the phase bar, fir garland, fireworks, hat on the own life total.
- **Setting** *General → Seasonal look*, on by default.
- **Card back symbols:** snowflake, Christmas tree, present; not tied to the season.

Out of scope: snow on the other background styles, sounds, looks for other seasons.

## Decisions
- **Changes with the date** (owner, 2026-12-23, from drafts): snow, garland and fireworks by date, over snow alone or a coloured string of lights.
- **Behind the cards:** nothing seasonal covers a card or takes a click.
- **Falling snow is three layers** with a repeating picture, moved by one repetition, instead of one element per flake: cheap for the browser.
- **Trying another season:** `?season=winter`, `christmas` or `newyear` in the address (`docs/development.md`).
- **Protocol:** unchanged; the gateway passes card back ids on unread.
- **No scenario of its own:** the look shows on every board; `./scripts/dev.sh --scenario try-big-board` with `?season=…` shows it on a full one.
- **Number 082:** 078 to 081 are taken by work on other branches.

## Work packages
- [x] Web: season, drawings, setting, card back symbols, texts, Vitest
- [x] `CHANGELOG.md`, `docs/playing.md`, `docs/development.md`
- [x] Looked at in the browser (1440×900, all three seasons, start page and table)
- [x] README screenshots checked
- [ ] CI green

## Status log
- 2026-12-23: Phase created after drafts; built. All three seasons looked at in the browser on the start page and a full table; `scripts/check.sh` green. README screenshots: not renewed for this phase, they show the client outside the season (`doc-images.ts` switches the look off).

## Open items
- Snow on the other background styles, if wanted.
