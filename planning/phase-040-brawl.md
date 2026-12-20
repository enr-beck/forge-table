# Phase 040 – Brawl for two players

## Scope
Phase 039 brought Commander for two players. Brawl is Forge's other popular commander variant and reuses almost all of
it: command zone, commander tax, the `Commander` section in deck lists.

- **Gateway:** a third room mode `brawl` that starts Forge's `GameType.Brawl`; decks are checked with Forge's Brawl
  rules; the AI's default deck is one Forge builds around a random Brawl commander.
- **Decks:** "Brawl" as a format for decks with a Commander section (My decks, deck editor, start page).
- **Web:** Brawl in the game-mode choice, deck choice and Forge's decks dialog filtered for it, texts.

Out of scope: 3–4 seats (backlog, *Commander with more than two players*); Oathbreaker, Tiny Leaders; a 60-card
Standard Brawl (Forge does not have one).

## Decisions
- **Same as Commander (owner, 2026-12-19/20):** 1 vs 1 only, the host picks the mode when creating the room, Bo1.
- **Forge's Brawl, not paper Brawl:** Forge 2.0.16's `DeckFormat.Brawl` wants 99 cards plus the commander, and its card
  pool is Forge's "Brawl" format (a set list close to the digital client's Brawl), not Standard. The project rule
  "only Forge knows game rules" wins over the 60-card/Standard description in the task; noted for the owner.
- **Deck check:** `DeckFormat.Brawl.getDeckConformanceProblem` checks size, singleton, colour identity and the commander
  but not the card pool (Forge's own deck lists add `hasLegalCardsPredicate`). So the gateway also asks Forge's "Brawl"
  `GameFormat` (`getDeckConformanceProblem`: sets and banned cards), the same source `DeckFormat.Brawl`'s card filter is
  built from (`FModel`: `setBrawlPredicate(getFormats().get("Brawl").getFilterRules())`). Both answers are Forge's.
- **Starting life:** `RegisteredPlayer.forVariants` as Forge's own lobby does: 25 with two players (Commander keeps 40
  through the same call). Commander damage, the free first mulligan and the tax are Forge's rules for `GameType.Brawl`.
- **AI deck:** Forge ships no precon that passes the Brawl check (0 of 689 in 2.0.16), so the AI's default in Brawl is
  `DeckgenUtil.generateCommanderDeck(true, GameType.Brawl)` (Forge's "random Brawl deck", about 1 s). The player can
  still give the AI one of their own decks.
- **Formats:** a deck with a Commander section is checked for Commander and Brawl only; `DeckFormats.names()` ends
  with `Commander`, `Brawl`.
- **Protocol:** version 34: `GameMode` gets `"brawl"` (createRoom, room). No new fields.

## Work packages
- [x] Gateway: `GameModes` maps the mode to Forge's `GameType` (Constructed, Commander, Brawl) and checks decks per mode (`commanderFormatProblem`: `DeckFormat` plus, for Brawl, Forge's "Brawl" `GameFormat`). `DeckFormats.BRAWL`, `DeckCheck` checks commander decks for both formats. `Room` keeps the mode as `GameType`, registers players with `RegisteredPlayer.forVariants`. `RoomRegistry`: Brawl AI default from `DeckgenUtil`. Test console button. Tests: `BrawlGameTest` (Brawl game vs AI over the wire: 25 life, commanders in the command zone, 100 cards), `RoomRegistryTest`, `DeckEditorTest`
- [x] Protocol 34: `"brawl"` in `GameMode`, fixture, contract test
- [x] Web: Brawl in the mode choice, deck choice (decks with a Commander section), Forge's decks dialog (only decks legal in Brawl), AI default text, texts in `de.json`/`en.json`. Vitest: `App.test.tsx`
- [x] Playwright smoke test still green (CI run 50603195482)
- [x] `CHANGELOG.md`, `docs/playing.md`, README feature line, backlog
- [x] README screenshots checked: current (only the start page's mode choice changed; it is not in the README)

## Status log
- 2026-12-20: Phase created and built. Forge's Brawl checked at runtime: 25 life, no commander damage, 100-card decks, no Brawl precons.
- 2026-12-20: `check.sh full` green (223 Java tests, 372 web tests); no browser check (the table is the same as in Commander, only the start page got a third mode).
- 2026-12-20: CI green (run 50603195482), PR 31.

## Open items
- The owner may want the 60-card Standard Brawl of paper Magic: Forge 2.0.16 has no such format, so it would need
  its own rules logic (out of the project's boundaries) or a later Forge.
