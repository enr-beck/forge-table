# Phase 033 – Forge's preconstructed decks

## Scope
Today the start page offers only the handful of sample decks in `decks/` and the player's own decks. Forge ships
505 preconstructed decks (`res/quest/precons`) that friends could play and give to the AI without typing a list.

- **Gateway:** read Forge's precons through Forge (`QuestController.getPrecons()`), send them to the client.
- **Web:** offer them for the player and the AI, searchable.

Out of scope: quest opponents' decks and Forge's random decks (backlog A, *More of Forge's decks for the AI*); the Commander format itself.

## Findings (step 1, 2026-12-19, Forge 2.0.16)
- **Loading:** `QuestController.getPrecons()` = `StorageBase<PreconDeck>` over `ForgeConstants.QUEST_PRECON_DIR`
  (`PreconDeck.Reader`, `DeckSerializer.fromSections`). Commander precons: `FModel.getDecks().getCommanderPrecons()`
  (`StorageBase<Deck>`, read-only, 184 decks). Forge's own "random precon" for the AI:
  `Aggregates.random(DeckProxy.getAllPreconstructedDecks(QuestController.getPrecons()))` (`RandomDeckGenerator`).
  Quest opponents: `DeckProxy.getAllQuestEventAndChallenges()` needs a loaded quest (`FModel.getQuest()`); 1145 duel and
  37 challenge files.
- **Metadata per precon:** `[metadata]` Name (505), Description (437), Set (437; `PreconDeck.getEdition()` gives `n/a`
  for 68 decks without a known set), Image (422, not shipped in res), Deck Type (421, always constructed). No date:
  a year only through the set's release date (`CardEdition.getDate()`), 1995–2020. Colours are not stored; Forge
  derives them from the cards (`Deck` / `DeckProxy.getColor()`).
- **Completeness:** all 505 load with every card (main count from the file = loaded count).
- **Size and formats:** 73 decks have fewer than 60 cards (intro/theme decks), so `DeckFormat.Constructed` rejects
  them. Of the rest, legal in Forge's sanctioned formats: Vintage 500*, Legacy 428, Modern 306, Pioneer 136,
  Standard 0 (*format check without size). Loading all 505: ~30 ms; checking all formats for all decks: ~1.6 s once.
  A list of names + descriptions + set is about 110 KB of JSON.
- **Today:** sample decks are bundled into the web build (`decks/sampleDecks.ts`), "My decks" live in localStorage
  (`deckStore.ts`); both appear in `DeckSelect` (start page, player and AI "own deck") and the deck manager. Decks
  travel as text (`setDeck`, `createRoom.aiDeck`); the AI gets the gateway's `FT_AI_DECK`, a random sample deck
  (chosen in the browser) or a text. Formats of saved decks: `checkDeckFormats` → `deckLegality` (phase 024).

## Decisions
- **Sources (owner, 2026-12-19):** quest precons (505) and commander precons (184, `getCommanderPrecons()`). Until we have the Commander format, a commander precon plays as a 100-card constructed deck: its commander goes into the main deck. Quest opponents' decks and Forge's random decks stay in the backlog.
- **Where (owner, 2026-12-19):** a searchable group of its own in the start page's deck choice (player and AI); in the deck manager a button copies a precon into "My decks", where the deck editor can change it. No precon section in "My decks" itself.
- **AI deck (owner, 2026-12-19):** two new sources for the AI's deck: a chosen precon, or a random precon kept secret, drawn from the precons Forge finds legal in a chosen format (no format = all precons).
- **Protocol shape (owner, 2026-12-19):** the client asks once per connection for the whole list with metadata (~110 KB) and searches it in the browser; the deck text is fetched on demand when a precon is picked.
- **Formats (owner, 2026-12-19):** the gateway checks every precon once in the background at start-up with the same Forge checks as `DeckCheck.legalFormats` (phase 024) and caches the result; the list carries the legal formats, filter by format as for saved decks.
- **Display and search (owner, 2026-12-19):** one row per precon: name, set with year (from the set's release date), colours from Forge, format chips; the description for the picked deck. Search in name, set and description, sorted by name; no grouping.
- **Incomplete decks (owner, 2026-12-19):** a precon with cards Forge does not know is left out of the list, with one log line from the gateway. With Forge 2.0.16 none is affected.
- **Protocol:** version 28 (to renumber before merge if main moved on).

## Work packages
- [x] Gateway: `deck/PreconDecks` reads both folders with Forge's `PreconDeck.Reader` (Forge's deck manager reads the commander folder as plain decks and drops the set), leaves out decks with cards Forge does not know (`CardRules.isUnsupported`, log line), deck text with the commander in the main deck, formats via `DeckCheck.legalFormats`; `warmUp()` at start-up (689 decks in ~4 s in a background thread). Tests: `PreconDecksTest`, `PreconGameTest` (list over the wire, a quest precon against the AI with a commander precon starts a game)
- [x] Protocol 28: `getPrecons`/`precons` (`Precon`: id, name, source, set, setName, year, colors, formats, description, cards), `getPreconDeck`/`preconDeck`; fixtures, contract test
- [x] Web: `PreconBrowser` dialog (search, format filter, at most 100 rows drawn), `usePrecons` (list only when needed, text on demand); start page: **Forge's decks…** for your deck, AI sources "one of Forge's decks I choose" and "a random Forge deck" with **Legal in**; deck manager: **Copy one of Forge's decks…**. Vitest: `precons.test.ts`, `App.test.tsx`, `DeckManager.test.tsx`
- [x] Looked at in a real browser (browser-check): dialog, search, AI random precon in Modern starts a game, copy into My decks
- [x] `CHANGELOG.md`, `docs/playing.md`
- [x] README screenshots checked: current – no README image shows the start page or My decks

## Status log
- 2026-12-19: Phase created, step 1 (findings) done; the owner answered all seven decisions.
- 2026-12-19: Built. Gateway tests `PreconDecksTest`, `PreconGameTest` and the web tests green; browser check done; screenshots current.
- 2026-12-19: Renumbered from 032 to 033: main took 032 (bot run) while this phase was open. Protocol stays 28 (main is at 27).

## Open items
