# Phase 016 – Deck management and deck editor

## Scope
Today a deck is a text list pasted on the start page; the browser only remembers the last one, and a typo in a card name shows up only when the deck is sent. Players want to keep several decks, build them from Forge's card database and see whether a deck is legal in a format before they play it.

- **Saved decks:** list of own decks in the browser (`localStorage`): new, edit, duplicate, delete, import from text or a sample deck, export as text. The start page offers the saved decks next to the sample decks, for the player and for the AI.
- **Editor:** deck name, main deck and sideboard with counts (+/−, move between main and sideboard), card search over Forge's card database (name, type line or rules text; optional colours and "only cards legal in the format"), results as card images with the text fallback, large preview, plain text view that can be edited directly.
- **Legality:** Forge checks the deck for the chosen format and the editor shows Forge's answer (unknown card names, too few cards, too many copies, banned or not in the format's sets).

Out of scope: decks stored on the gateway or shared between players, Commander and other formats with a command zone (backlog *Commander*), deck statistics (mana curve, colour pie), a choice of printing per card.

## Decisions
- **Storage:** browser `localStorage` only (key `forge-table.decks`, a JSON list of `{ id, name, text, format, updatedAt }`). The deck stays a plain text list, the same format the gateway already reads (`DeckText`), so import, export and sending a deck need no conversion. The web client edits that text line by line (count + name, `Sideboard` header); it never decides whether a card exists or is legal.
- **Search and check over the WebSocket, not a new HTTP route:** the start page already holds a connection, and the existing origin check, rate limit and message size limit then cover the new requests too. The client waits 300 ms after typing before it searches.
- **Search:** the gateway scans Forge's card database (`CardDb.getUniqueCards()`) for the query in name, type line or rules text; filters by Forge's colours and, if a format is given, by `GameFormat.getFilterRules()`. At most `FT_CARD_SEARCH_LIMIT` results (default 60), names that start with the query first, then by name. Each result is a `DraftCard` (the printing Forge prefers, `CardDb.getCard(name)`), so images work as in the draft.
- **Formats:** Forge's sanctioned constructed formats (`FModel.getFormats().getSanctionedList()`: Standard, Pioneer, Modern, …). Legality = Forge's `DeckFormat.Constructed` (60 cards, 4 copies, sideboard 15) plus `GameFormat.getDeckConformanceProblem` (sets, banned and restricted cards). Problem texts come from Forge (English).
- **Protocol:** version 17 → 18 (phases 017 and 018 took 16 and 17 first): new client messages `searchCards`, `getDeckFormats`, `checkDeck`; new server messages `cardSearch`, `deckFormats`, `deckCheck`. Both sides + fixtures + contract test. No hidden information involved (card database only).

## Work packages
- [x] Gateway: `CardSearch` (search in Forge's card database), `DeckCheck` (Forge's legality per format), `Config`/`.env.example` `FT_CARD_SEARCH_LIMIT`, `Session` dispatch + JUnit tests
- [x] Protocol: `packages/protocol` and `forgetable.gateway.protocol`, fixtures, contract test
- [x] Web: deck store (`localStorage`), deck text editing helpers, deck list screen, editor, start page picks saved decks; texts in `i18n/de.json` and `en.json`, colours via `theme.css`; Vitest
- [x] Playwright smoke test still green
- [x] Version, `CHANGELOG.md`, README, `docs/playing.md`, `docs/hosting.md` (new setting)

## Status log
- 2026-12-19: Phase created.
- 2026-12-19: Gateway `CardSearch`, `DeckFormats`, `DeckCheck` + `DeckEditorTest` (6 tests, green locally); protocol 16 with fixtures, `ProtocolContractTest` green. Web: `decks/deckText.ts`, `decks/deckStore.ts`, `components/decks/DeckManager.tsx` and `DeckEditor.tsx`, start page lists saved decks; Vitest 216 green, typecheck, ESLint, Prettier clean; Playwright smoke test green. Checked in a real browser against a local gateway: search "goblin" in Modern, Green Stompy reported legal in Modern.
- 2026-12-19: Found while checking in the browser: the app's `send` is a new function on every render, so effects that depended on it restarted the search timer after every answer (endless re-search, the deck check never ran). The editor keeps `onSend` in a ref.
- 2026-12-19: main merged in twice (phase 017 took protocol 16, phase 018 took 17): protocol renumbered to 18.

## Open items
- Deck rows show mana costs and the preview only for cards seen in a search during this visit; a printing per card and deck statistics are out of scope.
- Protocol number: phase 015 (draft replay, PR 8) is still open and also changes the protocol; whichever merges second takes the next number.
