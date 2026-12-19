# Phase 011 – Backgrounds in the deck colours

## Scope
Both halves of the table were plain dark areas. Each half now gets a background that fits the colours of its player's deck.

- **Colours per player:** the gateway sends the deck colours in every state, filtered per player.
- **Landscapes:** one own drawing per mana colour and one neutral one, side by side for decks with several colours.
- **Setting:** *Backgrounds* in the header, on by default.

Out of scope: painted pictures, choosing a background by hand, card artwork as background.

## Decisions
- **Hidden information (owner):** the opponent's deck colours are not public at the start of a game. You see your own colours at once, the opponent's only as their cards show them; until then their half is neutral. A colour once seen stays.
- **What counts as seen:** cards Forge lets this player see (`mayView`), counted for their owner: the card's colours, for a land the mana it makes. Tokens, copies and face-down cards do not count. Own deck: Forge's `DeckProxy.getColor()`.
- **Drawings (owner):** inline SVG in `TableBackground.tsx`, colours in `theme.css`. No licence questions, a few KB, sharp at every size. Can be replaced by painted pictures later without touching the protocol.
- **Several colours:** up to five landscapes side by side with soft transitions, no separate drawing for four or five colours.
- **Protocol:** version 12, new field `PlayerState.colors` (both sides, fixture, contract test, `HiddenInfoTest`). (11 is the auto-pass change of phase 008, pushed shortly before.)

## Work packages
- [x] Gateway: `CardColors`, `ViewProjector.colors` + `HiddenInfoTest.opponentColorsOnlyFromCardsSeen`
- [x] Protocol: `packages/protocol` and `forgetable.gateway.protocol`, fixtures, contract test
- [x] Web: `TableBackground`, setting, texts in `i18n/de.json` and `en.json`, colours via `theme.css`
- [x] Playwright smoke test still green
- [x] `CHANGELOG.md`, README
- [x] Merge into `main`

## Status log
- 2026-12-19: Phase created and implemented on branch `phase-011-backgrounds`, in a separate Git worktree because `main` had uncommitted work (auto-pass). Gateway tests, web tests, typecheck and smoke test green. Checked in a real browser against the AI (1440×860) with two-, three- and five-colour decks: the AI's half is neutral at the start and turns into a forest with its first land.
- 2026-12-19: **AI names by deck colour** (owner; gateway only, no protocol change): `AiNames` gives the AI opponent the name of a random legendary creature or planeswalker in its deck's colours, followed by "(AI)" (the lobby therefore no longer adds its own AI label). Exception to the decision above: the name hints at the AI deck's colours from the start; the background still waits for cards seen. AI drafters keep "AI n", because they are named before they have a deck. `AiNamesTest` checks spelling, type and colours against Forge's card database.
- 2026-12-19: **Combined landscapes and mana symbols** (owner; web only): several colours no longer stand side by side but are layers of one landscape (`CombinedLandscape`); the setting is now *Landscapes / Mana symbols / Off*, with our own shapes instead of the printed mana symbols (`ManaShape`). Stored `on` = landscapes. Checked in a browser with test data at 1600×900 and 1024×700, one to five colours.
- 2026-12-19: **Mana symbol pattern** (owner; web only): fourth choice of the setting, small signs of all deck colours mixed in staggered rows (`ManaPattern`, layout in `patternTile`).

## Open items
- Forge reports the mana a land makes right now: an effect that changes land types could show a colour that is not in the deck.
