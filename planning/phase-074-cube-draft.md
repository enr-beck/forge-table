# Phase 074 – Cube draft

## Scope
Drafts and sealed events so far open boosters of Forge's sets. Many groups draft from a cube instead: one fixed list of cards they like, each card once.

- **Own cubes:** paste a card list in the draft lobby, name it, save it; kept in the browser and under the personal code like the decks.
- **Forge's cubes:** the cubes that come with Forge (MTGO Vintage and Legacy, Pauper, Peasant, …) to choose from.
- **Draft and sealed**, with ratings, tips, suggested deck and the replay as for sets.

Out of scope: importing from Cube Cobra by link (its text export can be pasted), other pack sizes, balanced packs by colour, a page of its own for cubes, "draft matters" cards.

## Decisions
- **Owner, 2026-12-22/23:** own lists and Forge's cubes (no Cube Cobra link); sealed too; a cube too small for the seats blocks the start and says how many seats it is enough for (instead of smaller packs or repeated cards); own lists are pasted, saved and edited in the lobby (instead of a page of their own or a deck format "Cube").
- **Packs:** the list is shuffled with the draft seed and split into packs of 15, three per seat in a draft (45 cards), six in sealed (90). Forge's own cube packs (`UnOpenedProduct` with a limited pool) never put two copies into one pack and deal more copies than listed when the cube runs low, so they are not used.
- **Rankings:** Forge has one static field for the ranking its draft AI uses. `PickRankings` sets it to Forge's Cube Cobra ranking for cubes and lets one thread in at a time, because drafts run side by side.
- **"Draft matters" cards** (Conspiracy, *Cogwork Librarian*) are left out of the deal and named in the lobby: Forge asks about them in windows of its own.
- **Pick log:** holds the dealt cards in order instead of the list, so a replay needs neither the saved list nor Forge's cube file, and 8 seats fit into one message.
- **Host only:** the list goes to the gateway; the others see its name, size and seats.
- **Protocol:** version 67: `cubes` in `draftSets`, `setMode` "cube" and `cube` in `configureDraft` and `draft`, `cube` in the draft log. A new draft still starts with a set; the cube is chosen in the lobby.
- **Setting:** `FT_MAX_CUBE_CARDS` (2000), so nobody makes the gateway build a list of a million cards.
- **No table scenario:** nothing changes at the table, and a scenario cannot start in a draft lobby.

## Work packages
- [x] Gateway: `Cube`, `ForgeCubes`, `PickRankings`, draft, sealed, replay + `CubeTest`, `DraftPodTest`
- [x] Protocol, fixtures, contract test
- [x] Web: `CubePicker` in the lobby, `cubeStore`, personal code, replay title, texts
- [x] Docs, `CHANGELOG.md`
- [x] README screenshots: none affected

## Status log
- 2026-12-23: Built on branch `claude/cube-draft`; checked in the browser (paste, typo, save, too small, first pick).
- 2026-12-23: `check.sh` steps green, all gateway tests green (346). README screenshots: this change shows in none of them (the lobby has no picture).
- 2026-12-23: main merged; renumbered from phase 071 to 074 and protocol 65 to 67 (071 to 073 and 64 to 66 are on main).

## Open items
- Cards missing from Forge's cube ranking (its 4000 best known) and from their set's ranking have no score, and Forge's AI picks them last. Seen with common cards of a Pauper cube; that is Forge's rating, not ours.
