# Phase 053 – Puzzles

## Scope
Forge ships 377 puzzles (`res/puzzle/*.pzl`: a game state plus a goal), and forge-table could not play them.

- **List:** `getPuzzles`/`puzzles` with name, difficulty, goal, turn limit and description from each file's `[metadata]`; a dialog on the start page with search, difficulty filter and *Hide solved*.
- **Game:** `startPuzzle` opens a room against Forge's AI and starts it at once; Forge's `Puzzle` sets every zone, adds its "Puzzle Goal" card and turn limit.
- **Solved / try again:** a puzzle you win is remembered as solved in this browser (localStorage); the game-over dialog offers *Try again*.

Out of scope: the two puzzles with `HumanControl` (the human also decides for the opponent; a seat answers only for its own player), puzzles with friends, a puzzle editor.

## Decisions
- **Forge enforces the goal:** `Puzzle.applyToGame` on Forge's start-game hook, as Forge's own puzzle mode does. `Puzzle.addGoalEnforcement` gives the goal card to the player whose lobby player is Forge's single GUI player (`GamePlayerUtil.getGuiPlayer()`), so the puzzle room seats its human as that player and names it just before `startMatch` creates the players (static lock against two puzzle rooms starting at once). No Forge patch.
- **Winner name:** gameOver takes the winner's name from the in-game player that Forge's outcome recorded, not from the lobby player: the lobby player is shared by all puzzle rooms and renamed by the next puzzle start (was a known limit, fixed afterwards, `WinnerNameTest`).
- **Empty decks** for both players with starting hand 0, as in Forge's puzzle mode; the puzzle sets every zone.
- **Solved marks only in the browser:** the gateway keeps no per-player data.
- **Protocol:** version 50 (46 before main took 44–47 and open branches 48–49): `getPuzzles`/`puzzles`, `startPuzzle`, `puzzle` in `room` (null for normal rooms).

## Work packages
- [x] Gateway: `forge/Puzzles` (list, metadata, load), `Room.configurePuzzle` + start with Forge's `Puzzle`, `RoomRegistry.startPuzzle`, `Session`; `PuzzleGameTest` (list without HumanControl puzzles, unknown id, a puzzle starts from Forge's state with the goal card and Forge's turn limit ends it)
- [x] Protocol: `packages/protocol` and `forgetable.gateway.protocol`, fixtures, contract test
- [x] Web: `PuzzleBrowser`, start page section, header goal, *Try again*, solved marks (`puzzles/puzzles.ts`); texts in `de.json`/`en.json`; tests in `App.test.tsx`, `puzzles.test.ts`
- [x] Version, `CHANGELOG.md`, `docs/playing.md`
- [x] README screenshots checked: current (`start.webp` ends above the new *Puzzles* section)

## Status log
- 2026-12-21: Phase created and built; `scripts/check.sh` green; browser check of the list and a started puzzle.
- 2026-12-21: Follow-up: wrong winner name when another puzzle starts during a game fixed in `JsonGuiRemote.winner`.

## Open items
- None.
