# Phase 035 – Filter decks by colour

## Scope
Neither **My decks** nor Forge's decks dialog (phase 033) could be filtered by colour; the dialog showed colours, My decks
did not show them at all. The owner asked for a colour filter in both lists (2026-12-19).

- **Gateway:** `checkDeckFormats` answers each deck's colours as well (`DeckCheck.colors`, Forge's `DeckProxy`, as
  for the precons).
- **Web:** colour buttons W U B R G C and "Exactly these colours" in both lists; My decks shows each deck's colours.

Out of scope: a colour choice for "random precon for the AI" on the start page.

## Decisions
- **Colours from Forge only:** the client never works out colours from card names; My decks gets them in the existing
  format answer, so there is no second round trip.
- **Main deck only:** the sideboard does not count (Forge's deck lists do the same); unknown cards are left out; an
  unreadable list is colourless.
- **Matching:** a deck passes if it has every chosen colour (more are fine); with "Exactly these colours" it must have
  no others. A colourless deck counts as colour C, so C finds colourless decks. Same component and function
  (`ColorFilter`, `decks/colorFilter.ts`) for both lists; the deck editor's card search reuses `COLOR_LETTERS`.
- **Protocol:** version 29: `colors` in each `deckLegality` entry (`LegalFormats`). No hidden information: the
  client sent the list itself.

## Work packages
- [x] Gateway: `DeckCheck.colors`, `Session` sends it + JUnit (`DeckEditorTest`)
- [x] Protocol: `packages/protocol` and `forgetable.gateway.protocol`, fixtures, contract test
- [x] Web: `ColorFilter` in `DeckManager` and `PreconBrowser`, colours per deck, texts in `de.json`/`en.json`
- [x] Playwright smoke test still green (CI)
- [x] Version, `CHANGELOG.md`, `docs/playing.md`
- [x] README screenshots checked: none shows the deck lists, screenshots current

## Status log
- 2026-12-19: Phase created and implemented. Web checks green (Vitest, typecheck, lint, format); Java verified in CI
  (Forge is not built in the cloud workspace).
- 2026-12-19: CI green (gateway, web, e2e); merged into `main` at the owner's request (PR 22). Done.

## Open items
- None.
