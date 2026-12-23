# Phase 080 – Tutorial

## Scope
A friend who has never played Magic, or never seen this table, had nothing to start with: every game needs a deck and knows no explanations.

- **Practice game:** Forge's "How to Play" (`res/tutorial/HowToPlay.pzl`), started from the tile *Learn to play* on the start page, no deck needed.
- **Tour:** six stops that show the parts of our table, before the first move; can be skipped.
- **Notes:** for each thing Forge asks, a note beside the card or button: land, creature, mana, stack, attack, end of turn, block, win.

Out of scope: Forge's demo mode (it plays the game itself while you watch), more lessons (Forge has only this one; its three "Puzzle Tutorial" files teach puzzles and are in the puzzle list), German card names (a phase of its own).

## Decisions
- **Forge's game, our texts:** Forge's lesson texts (also in German) explain Forge's own window (phase abbreviations, card detail panel, its tabs) and its `TutorialDirector` drives Forge's GUI, so only the board is used. Texts are in `en.json` / `de.json`.
- **The notes follow the game, no script:** `tutorial/steps.ts` picks the note from what Forge asks now (attack, block, payment, priority, playable cards), not from a list of steps to work through. Whatever the player does, the note fits, also after a reload or a missed land. No rules in the client: playable is what Forge marks as `actionable`.
- **Nothing is locked:** the dark layer lets every click through.
- **Settings during the tutorial:** paying by hand and the default stops, because both are taught; auto-pass only after the first creature. The player's own settings and stops are neither used nor changed.
- **Look:** note beside the card, the rest of the table darker (owner, 2026-12-23, from three drafts; the others: without darkening, a fixed box at the left edge).
- **Protocol:** unchanged. `startPuzzle` takes the id `HowToPlay`, which is not in the `puzzles` list.
- A won tutorial is remembered like a solved puzzle, so it also goes with the personal code.

## Work packages
- [x] Gateway: `Puzzles.TUTORIAL_ID`; `PuzzleGameTest.theTutorialStartsForgesPracticeGame` (also notices when Forge changes the board the notes talk about)
- [x] Web: `tutorial/` (`steps`, `placement`, `TutorialCoach`), tile, header button, text after the game; tests `steps.test.ts`, `placement.test.ts`, `App.test.tsx`
- [x] To try it by hand: the tutorial itself, `./scripts/dev.sh`, then *Learn to play* (no scenario file needed, it is a fixed board)
- [x] `CHANGELOG.md`, `docs/playing.md`
- [x] README screenshots checked: current (`start.webp` ends above the new tile; the table looks the same outside the tutorial)
- [x] CI, with all gateway tests and the Playwright smoke test

## Status log
- 2026-12-23: Phase created and built. Played in a browser from the start page to the win by clicking only what the notes outline (German, 1440×900, card images off).
- 2026-12-23: Merged main (phases 078 and 082); `check.sh` passed and the tutorial played to the win again in a browser.

## Open items
- The notes name the cards in English, as the table shows them; adjust them when German card names arrive.
