# Phase 039 – Commander for two players

## Scope
Forge's commander precons are offered today as 100-card constructed decks with the commander in the main deck. Friends
want to play them as what they are: Commander, with the command zone, 40 life, commander tax and commander damage.

- **Gateway:** rooms with a game mode (Constructed or Commander); a Commander room starts Forge's `GameType.Commander`
  with `RegisteredPlayer.forCommander`, checks both decks with Forge's `DeckFormat.Commander`, sends commander damage
  and tax from Forge's `PlayerView`.
- **Decks:** a `Commander` section in the deck text; commander precons keep their commander there.
- **Web:** mode choice when creating a room; deck choices filtered by mode; commander damage and tax at the table.

Out of scope: 3–4 seats (backlog, *Commander with more than two players*); Brawl, Oathbreaker, Tiny Leaders;
Commander in draft and sealed pods.

## Decisions
- **Players (owner, 2026-12-19):** 1 vs 1 only (vs AI or a friend). More seats stay in the backlog.
- **Mode choice (owner, 2026-12-19):** the host picks Constructed or Commander when creating the room. Both decks must
  pass Forge's Commander check (`DeckFormat.Commander`: 100 cards, singleton, colour identity); otherwise the gateway
  refuses with Forge's reason.
- **Commander precons (owner, 2026-12-19):** not offered in Constructed any more; in Commander the Forge deck dialog
  offers only them (player and AI, including the random Forge deck). The commander goes into the `Commander` section,
  not the main deck.
- **Own decks (owner, 2026-12-19):** the deck text gets a `Commander` section (like `Sideboard`). Copying a commander
  precon keeps its commander there; "My decks" shows a "Commander" format chip; in Commander mode only such decks can be
  chosen.
- **Table (owner, 2026-12-19):** command zone visible for each player, commander playable when Forge offers it;
  commander damage per opponent in the player area and the tax (times cast) on the commander, read from Forge's
  `PlayerView`.
- **Games per match (owner, 2026-12-19):** one game (Bo1), as Constructed.
- **Protocol:** version 33 (renumber before merge if main moved on).

## Work packages
- [x] Gateway: `DeckText` reads a `Commander` section, `ForgeDecks` puts it into Forge's `DeckSection.Commander`; precon texts keep the commander there (`Precon.commander`; a few quest precons are Commander decks too). `DeckFormats` lists `Commander`; `DeckCheck` checks a deck with a commander only against `DeckFormat.Commander` and a deck without one only against the constructed formats. `GameModes`: room mode, deck problems per mode. `Room`: `GameType.Commander` with `RegisteredPlayer.forCommander`, refuses decks of the other mode with Forge's reason; the AI's default in Commander is a random commander precon legal in Commander. `ViewProjector`: `commanders` (casts) and `commanderDamage` from `PlayerView`. Tests: `CommanderGameTest` (Commander game vs AI over the wire: 40 life, commanders in the command zone, 99 cards in library and hand), `RoomRegistryTest`, `DeckEditorTest`, `DeckTextTest`, `PreconDecksTest`, `PreconGameTest`
- [x] Protocol 33: `mode` in `createRoom` and `room`, `commanders`/`commanderDamage` in `PlayerState`, `commander` in `Precon`; fixtures, contract test, `HiddenInfoTest` green (commander names are public, as in Forge's own match screen)
- [x] Web: game mode on the start page (remembered), deck choice, Forge's decks dialog and AI sources filtered by mode, mode in the lobby, `Cmdr cast`/`Cmdr damage` in the player area, Commander section in the deck editor (**→C**), texts in `de.json`/`en.json`. Vitest: `deckText.test.ts`, `App.test.tsx`, `DeckEditor.test.tsx`, `GameTable.test.tsx`
- [x] Looked at in a real browser (browser-check): start page in Commander, Forge's decks dialog with only Commander decks, Commander game vs AI (40 life each, the AI cast its commander, commander damage shown), Commander lobby
- [ ] Playwright smoke test still green (CI)
- [x] `CHANGELOG.md`, `docs/playing.md`, README feature line
- [x] README screenshots checked: current (the table changes show only in Commander games; start page and lobby are not in the README)

## Status log
- 2026-12-19: Phase created; the owner chose all six recommended decisions.
- 2026-12-19: Built. Targeted gateway tests (incl. `HiddenInfoTest`, `ProtocolContractTest`, `CommanderGameTest`) and web tests green; browser check done; screenshots current.

## Open items
