# Phase 038 – Why a deck is not legal; sample decks with colours and formats

## Scope
My decks showed the formats a deck is legal in (phase 024) and its colours (phase 035), but not why it fails the
others; the sample decks were only names in a dropdown; a deck typed on the start page or being edited showed neither
colours nor formats. The owner asked for all three (2026-12-19).

- **Gateway:** `checkDeckFormats` answers Forge's reasons as well (`DeckCheck.legality`).
- **Web:** *Why not in the other formats?* (folded) in My decks, the editor and under the start page's deck fields;
  **Copy a sample deck…** opens a list of the sample decks with mana symbols, format chips, reasons and filters; the
  editor and the start page's deck fields show colours and formats once typing pauses.

Out of scope: reasons in Forge's decks dialog (precons; only legal formats there as before).

## Decisions
- **Reasons from Forge only:** `DeckCheck.legality` runs the same checks as `check` and `legalFormats`: unknown card
  names, `DeckFormat.Constructed` once (deck size, copies, sideboard – fails every format), then
  `GameFormat.getDeckConformanceProblem` per format with the known cards. The web client only lays Forge's text out
  (first line, then the named cards comma-separated, `splitProblem`).
- **Sample decks in a dialog instead of the dropdown** in My decks, like Forge's decks, because a `<select>` cannot show
  mana symbols or chips. The start page keeps its dropdown; the facts line below the deck field covers it.
- **Typed text:** checked 600 ms after typing stops (`useSettled`), at most `MAX_CHECK_CHARS`; an older answer stays
  dimmed until the new one arrives. Ids `typed:<scope>` and `sample:<file>` keep them apart from saved decks.
- **Protocol:** version 32: `unknownCards`, `problems`, `formatProblems` in each `deckLegality` entry. No hidden
  information: the client sent the list itself.

## Work packages
- [x] Gateway: `DeckCheck.legality`, `Session` sends it + JUnit (`DeckEditorTest`)
- [x] Protocol: `packages/protocol` and `forgetable.gateway.protocol`, fixtures, contract test
- [x] Web: `DeckFacts.tsx` (`DeckColors`, `LegalFormats`, `WhyNotLegal`), `useDeckFacts`, `SampleDeckBrowser`,
  `DeckTextFacts` in editor and start page; texts in `de.json`/`en.json`, colours via `theme.css`
- [x] Playwright smoke test still green (CI)
- [x] Version, `CHANGELOG.md`, `docs/playing.md`
- [x] README screenshots checked: none shows the start page's deck field, My decks or the deck editor – current

## Status log
- 2026-12-19: Phase created and implemented. Gateway tests `DeckEditorTest`, `ProtocolContractTest`,
  `PreconDecksTest` green locally; web Vitest, typecheck, lint green; looked at in the browser (`browser-check`:
  start page, sample deck dialog, editor, My decks). `check.sh full`: 213 Java tests green, one App test adjusted
  (the start page now also sends `checkDeckFormats`).
- 2026-12-19: CI green (gateway, web, e2e) on the session branch; PR opened, waiting for the owner before merging.

## Open items
- None.
