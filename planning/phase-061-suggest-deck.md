# Phase 061 – Suggest deck after a draft

## Scope
The deck builder of drafts and sealed only suggested basic lands (owner's question, 2026-12-21: show Forge's recommended deck or have it chosen automatically).

- **Suggest deck:** a button that fills in the whole deck Forge's AI would build from your pool; every card can still be changed.
- **Back to my deck:** brings back the deck chosen before the suggestion.

Out of scope: several suggestions to choose from, choosing the colours for the suggestion.

## Decisions
- **Builder:** Forge's `SealedDeckBuilder` for drafts too. It chooses two colours from the finished pool; `BoosterDeckBuilder` needs the colours an AI settled on while picking, which a person never told Forge.
- **Fills in, does not submit:** *Use this deck* stays the player's step.
- **Same answer every time:** seed derived from the draft seed and the seat (`SeededRandom`), like the AI decks.
- **Hidden information:** built from the seat's own pool only, answered only to that seat.
- **Protocol:** version 57: `suggestDeck` / `suggestedDeck` (pool indices and lands, as in `submitDraftDeck`); error `no_suggestion` if Forge cannot build a deck.

## Work packages
- [x] Gateway: `DeckSuggestion`, `DraftPod.suggestDeck`; `DraftPodTest` for draft and sealed
- [x] Protocol: both sides, fixtures, contract test
- [x] Web: buttons in `DeckBuilder.tsx`, texts in `de.json`/`en.json`; test in `DraftScreen.test.tsx`
- [x] `CHANGELOG.md`, `docs/playing.md`

## Status log
- 2026-12-21: Phase created and built. `browser-check` (sealed, Foundations): the suggestion fills in 40 cards, *Use this deck* accepts it, *Back to my deck* restores the earlier choice. CI green on 282fc33 (all gateway tests, AI simulation, smoke test).

## Open items
- README screenshot `deck-builder.webp` does not show the new button yet: it uses card images from Scryfall, which the cloud workspace cannot load. Renew on the owner's machine.
