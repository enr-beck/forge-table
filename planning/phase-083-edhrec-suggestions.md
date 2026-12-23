# Phase 083 – Suggestions from EDHREC

## Scope
Forge has card suggestions for 1023 of 3973 commanders, few of the newest (phase 079). For the others the deck editor only shows what is played in the same colours. EDHREC, where Forge's data comes from as well (`forge-gui/tools/edhrec_to_forge.py`), has the newer ones.

- **Gateway:** asks EDHREC for one commander when somebody wants suggestions and Forge has none, and keeps the answer.
- **Deck editor:** names the source with a link to the commander's page.

Out of scope: loading all commanders at once, renewing Forge's own data, Oathbreaker (no such pages).

## Decisions
- **On demand, kept for 30 days** (owner, 2026-12-23, as a trial), over running Forge's tool for all commanders: few requests, and no data that ages in the repo.
- **No official interface:** `json.edhrec.com/pages/commanders/<name>.json` is what the site's own pages use; it may change or be closed. The FAQ says nothing about use by other programs, and no terms on it were found. So: one question at a time, a failed commander is asked for again after an hour at the earliest, a link names the source, and a host can switch it off.
- **A failure means "no data":** an old answer if there is one, else the cards of the same colours as before.
- **Order:** the weight Forge's tool uses (share of decks × log of their number), so partners with data from both sources can be added up.
- **Safety:** only for cards Forge accepts as a commander; the name becomes letters, digits and "-", so it cannot lead to another address or folder.
- **Own thread:** suggestions are answered on one background thread, so a slow site does not hold up the connection.
- **Settings:** `FT_EDHREC_ENABLED` (true), `FT_EDHREC_CACHE_DIR`, `FT_EDHREC_CACHE_DAYS` (30). Tests never ask the site: only the gateway's start switches it on.
- **Protocol 77:** `sources` in `cardSearch.suggested` (76 is taken by phase 081's branch).
- **No table scenario:** nothing changes at the table. To try it by hand: *Manage decks → Edit* a deck with a new commander, press *Suggestions for the commander*.

## Work packages
- [x] Gateway: `Edhrec`, `CommanderSuggestions`, settings + `EdhrecTest`
- [x] Protocol, fixtures, contract test
- [x] Web: link to the source + `DeckEditor.test.tsx`
- [x] `CHANGELOG.md`, `docs/playing.md`, `docs/hosting.md`, `.env.example`
- [x] Tried with the real site
- [x] CI green

## Status log
- 2026-12-23: Phase created and built. README screenshots current: none shows the deck editor.
- 2026-12-23: Tried with the real site (the owner opened the cloud workspace's network for it, closed again since). An answer takes under a second. By EDHREC's list of its commander pages 2720 more commanders have data, so 3743 of 3973 (94 %) with Forge's; the rest are mostly digital-only cards, backgrounds and cards not used as commanders. EDHREC leaves dots out of its addresses ("M.O.D.O.K." is `modok`).

- 2026-12-23: CI green. The owner tried it locally (`./scripts/dev.sh`) and keeps it.

## Open items
- None.
