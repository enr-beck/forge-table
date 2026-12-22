# Phase 063 – More settings, own pages for card back and background

## Scope
The settings popup had grown to four full pages; card backs and backgrounds offered little to adjust.

- **Pages:** Game, Cards, Card back, Background, Table, Sound, General.
- **Background:** own colours, random style, opponent's half, blur, large preview, further styles.
- **Card back:** colours, symbols, frames, "matching the deck", large preview.
- **Other:** waiting times, single sounds, animations, export/import, reset.

Out of scope: uploading own images (owner: not needed).

## Decisions
- **Owner:** seven pages; a card back matching the deck shows opponents only colours already shown (all at once in the own view); the random style changes with every game, also within a match.
- **Protocol:** unchanged. The gateway passes card back, style and motif on as opaque ids (`[a-z0-9-]{1,32}`), so colours chosen by hand travel behind the motif (`pattern-ur`). An older client does not know such an id and falls back to its own setting.
- **Owner, from drafts:** all three background styles, all eight card back colours, all ornaments and frames; the symbol is always gold on a dark disc.
- **Card back id:** `design--tint--symbol--frame` (`game/cardBacks.ts`), an unchanged design keeps its plain id. The longest is 31 of 32 characters, so new parts need short names. Deck colours and the initial are filled in by the viewer from what the gateway shows them, nothing extra is sent.
- **Matching the deck:** one colour tints the back, a second one its edge, three or more are gold, none is silver.
- **Random style:** drawn in the client and sent as a normal style, so everybody sees the same one. A shuffled row, so two games in a row never look the same.
- **Opponent's half:** a setting of its own. Style *Off* used to switch off both halves; whoever had that stored keeps both off until they choose otherwise.
- **Animations:** `<html data-motion>` replaces the CSS media query, so the setting can overrule the system.
- **Export:** only the keys in `SETTING_KEYS` (`game/settingsTransfer.ts`); no session tokens, decks or name. A new setting has to be added there.

## Work packages
- [x] Seven pages; waiting times, single sounds, animations, export/import, reset
- [x] Background: colours, random, opponent's half, blur, preview
- [x] Background: Art Nouveau, watercolour, blueprint
- [x] Card back page: design, colour, symbol, frame, preview
- [x] `docs/playing.md`, `CHANGELOG.md` for the finished parts
- [x] README screenshots checked: none shows the settings or a changed default, so none renewed

## Status log
- 2026-12-21: Phase created; pages, general settings and background options built, Vitest green, all pages looked at in the browser at 1440 and 390 px.

- 2026-12-22: Card back page and the three background styles built from the approved drafts. Two players in the browser (`browser-check`, scenario `try-face-down`): each sees the other's back; the opponent's view of "My deck" had only the colour already shown.

- 2026-12-22: Renumbered from 062, which main took for the lazy card scripts.

## Open items
- To try by hand: any scenario, e.g. `./scripts/dev.sh --scenario try-face-down`, then *Settings*.
