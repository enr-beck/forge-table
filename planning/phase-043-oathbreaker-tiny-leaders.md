# Phase 043 – Oathbreaker and Tiny Leaders for two players

## Scope
Phases 039 and 040 brought Commander and Brawl. Forge's `GameType` also has Oathbreaker and Tiny Leaders, which reuse
the same command zone, commander tax and `Commander` deck section.

- **Gateway:** two more room modes, `oathbreaker` and `tinyLeaders`, that start Forge's `GameType.Oathbreaker` and
  `GameType.TinyLeaders`; decks are checked with Forge's rules for each; the AI's default deck is one Forge builds
  around a random commander of the format.
- **Decks:** a `Signature Spell` section in deck lists for an Oathbreaker deck's signature spell; "Oathbreaker" and
  "Tiny Leaders" as formats for decks with a commander (My decks, deck editor, start page).
- **Web:** both modes in the game-mode choice, deck choice and Forge's decks dialog filtered for them, the deck
  editor's *Signature spell* section (**→S**), texts.

Out of scope: 3–4 seats (backlog, *Commander with more than two players*); the other modes of *More game modes from
Forge*.

## Decisions
- **Same as Commander and Brawl (owner, 2026-12-20):** 1 vs 1 only, the host picks the mode when creating the room,
  Bo1.
- **Forge's rules (project rule "only Forge knows game rules").** Checked in Forge 2.0.16's code:
  - Oathbreaker: `DeckFormat.Oathbreaker` = 58 main cards + oathbreaker + signature spell, singleton; the oathbreaker is
    a planeswalker (or a card that "can be your commander"), the signature spell an instant or sorcery. Starting life
    20 (`RegisteredPlayer.forVariants` adds nothing). No commander damage, commander tax on both, the signature spell
    can be cast only while the oathbreaker is on the battlefield and goes back to the command zone from the stack
    (`Player.createCommanderEffect`).
  - Tiny Leaders: `DeckFormat.TinyLeaders` = 49 main cards + commander, singleton, every card mana value 3 or less (each
    face of a split card), a banned list of its own in Forge's code, a legendary creature or planeswalker as commander.
    25 life, no commander damage, the commander goes back to the command zone only from the graveyard or exile (the
    old Tiny Leaders rule).
- **Where Forge differs from paper (told to the owner):** Forge does not check the signature spell's colour identity
  (`getCommanderConformanceProblem` checks only the main deck and sideboard); `DeckEditorTest` pins this, so a Forge
  update that fixes it shows up. Forge's Tiny Leaders banned list is in its code and old (the format has had no
  maintained list for years).
- **Card pool:** like Brawl, `DeckFormat.Oathbreaker` filters cards only with a `PaperCard` predicate that
  `getDeckConformanceProblem` does not use, so the gateway also asks Forge's "Oathbreaker" `GameFormat` (the source of
  that predicate in `FModel`). Tiny Leaders' filter is a `CardRules` predicate, which `DeckFormat` checks itself.
- **Signature Spell section:** Forge keeps the signature spell in its Commander section and tells it from the
  oathbreaker by card type (`Deck.getOathbreaker`, `getSignatureSpell`). Our text format gets a `Signature Spell` line
  only for readability; the gateway puts those cards into Forge's Commander section too, so a signature spell under
  `Commander` works as well. A deck with either section is a deck with a commander.
- **AI deck:** no Forge precon passes either check, so the default is `DeckgenUtil.generateCommanderDeck(true, type)`.
  Forge's generator now and then adds a card Forge's own check refuses (1 of 30 Oathbreaker decks had Gleemox; 0 of 30
  Tiny Leaders, 0 of 30 Brawl), so `RoomRegistry.generatedDeck` builds up to 10 decks until one passes Forge's check.
- **Formats:** a deck with a commander is checked for Commander, Brawl, Oathbreaker and Tiny Leaders;
  `DeckFormats.names()` ends with those four.
- **Protocol:** version 36 (35 went to PR 32, View cards): `GameMode` gets `"oathbreaker"` and `"tinyLeaders"` (createRoom, room). No new fields.

## Work packages
- [x] Gateway: `GameModes` (both modes, `COMMANDER_TYPES`, card pool per type), `DeckFormats.WITH_COMMANDER`,
  `DeckCheck` and `ForgeDecks` with the signature spell, `DeckText` `Signature Spell` section, `Room` (`forVariants`
  for every type with a commander), `RoomRegistry` (generated AI deck with retries), test console buttons. Tests:
  `OathbreakerTinyLeadersGameTest` (both over the wire vs AI: life, command zone, deck size), `RoomRegistryTest`,
  `DeckEditorTest`, `DeckTextTest`
- [x] Protocol 36: both modes in `GameMode`, fixtures, contract test
- [x] Web: both modes on the start page (hints, AI default texts), Forge's decks dialog per format, `deckText.ts`
  `signature` section, deck editor *Signature spell* section with **→S**, `de.json`/`en.json`. Vitest: `App.test.tsx`,
  `deckText.test.ts`, `DeckEditor.test.tsx`
- [x] `CHANGELOG.md`, `docs/playing.md`, README feature line, backlog
- [x] README screenshots checked: current (only the start page's mode choice and the deck editor's sections changed;
  neither view is in the README)

## Status log
- 2026-12-20: Phase created and built (as 041; renumbered to 043 after main took 042 and PR 32 claims 041). Forge's rules for both read in Forge's code and checked at runtime in the game
  test (Oathbreaker 20 life with oathbreaker and signature spell in the command zone, Tiny Leaders 25 life, 50 cards).
  Browser check: start page with five modes fine; a Tiny Leaders game against the AI starts.
- 2026-12-20: `check.sh full` green (229 Java tests, 382 web and protocol tests); CI green (run 50606707247), PR 33.

## Open items
- None for this phase. Forge's missing colour check of the signature spell would need a Forge change (not ours).
