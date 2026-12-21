# Phase 054 – More game state at the table

## Scope
Players lacked information Forge has: the back face of double-faced cards, what lies under their own face-down cards, counters on players other than poison, day/night, the storm count and extra turns. With such cards one could not play correctly.

- **Other face:** the back of transforming, modal and meld cards (the front while transformed) beside the hover preview and below the first face in the right-click overlay; a flip symbol on such cards at the table.
- **Own face-down cards:** morph, manifest, foretold … show their controller the real card in the preview.
- **Player counters:** energy, experience, rad, tickets, … beside life, like poison.
- **Game state at the phase strip:** day/night, storm count, extra turn.

Out of scope: monarch, initiative, city's blessing and speed (Forge keeps them as effect cards in the command zone, which already reach the client's command pile); the other face in draft and deck lists (`DraftCard` has none).

## Decisions
- **Back face in the preview (owner, 2026-12-21):** both faces side by side, the other one a little smaller (80 %), towards the middle; the keyword list moves past it and lists the keywords of both faces.
- **Flip symbol (owner):** a small round symbol with two arrows on the right edge of every card with a visible second face, also the opponent's; not on face-down cards.
- **Own face-down cards (owner):** show their real face to their controller only.
- **Day/night, storm, extra turn (owner):** pills beside the turn number at the phase strip; storm from 1, day/night once set, extra turn while one runs.
- **Assumed, not objected to:** player counters as `Stat` chips like poison, names translated for energy, experience, rad, tickets and contract, else Forge's; no other face for split, adventure and flip cards (both halves are on the printed image).
- **Visibility:** Forge's own. A double-faced card's other face goes with `IMayViewCards.mayFlip` (only for cards `mayView` allows); a face-down card's real face only if `CardView.canFaceDownBeShownTo(you)` – checked directly, because `AbstractGuiGame.mayFlip` allows every face-down card while no current player is set.
- **Day/night:** `ProtocolGuiGame` forwards game events to the remote instead of `FControlGameEventHandler`, so `updateDayTime` is never called; the seat's `handleGameEvents` passes `GameEventDayTimeChanged` on (as the desktop handler does) and sends the state, since nothing else in the view changes with it. Storm count from `GameView.getStormCount`, extra turn from `PlayerView.getIsExtraTurn` of the active player.
- **Protocol:** version 47 (first 44, renumbered after phase 050 landed): `otherFace` (`CardFace`) per card, `counters` per player (without poison), `dayTime`, `stormCount`, `extraTurn` in the state. `HiddenInfoTest` checks hidden cards carry no `otherFace` and the opponent's face-down card shows nothing.

## Work packages
- [x] Gateway: `ViewProjector.otherFace`, `playerCounters`, `dayTime`; `Seat` passes day/night on + `ScenarioGameStateTest` (scenario `game-state.txt`)
- [x] Protocol: `packages/protocol` and `forgetable.gateway.protocol`, fixtures (transformed werewolf, energy, night, storm 2), contract test, `HiddenInfoTest`
- [x] Web: `CardImages.tsx` (preview and overlay with two faces), flip symbol in `Card.tsx`, counters in `PlayerArea.tsx`, pills in `PhaseBar.tsx`; texts in `de.json` and `en.json`; colours via `theme.css` variables
- [ ] Playwright smoke test still green (CI)
- [x] Version, `CHANGELOG.md`, `docs/playing.md`
- [ ] README screenshots checked, renewed if outdated (`CLAUDE.md` section 9)

## Status log
- 2026-12-21: Phase created after the owner's four decisions. Gateway, protocol 44 (now 47) and web done. `ScenarioGameStateTest` and `HiddenInfoTest` pass (seeds 101 and 7), web tests 460 passed. Looked at in the browser (`browser-check` with `FT_START_STATE=game-state.txt`): both faces in the preview for a transformed card and for an own face-down card, overlay with both faces, *Storm 1* and *Day* at the phase strip, *Energy 3* beside life.
- 2026-12-21: Follow-up: `ScenarioGameStateTest.extraTurnWhileOneRuns` (Time Walk, scenario `extra-turn.txt`) covers the extra-turn flag.

## Open items
- README screenshots: `stack-and-preview` and `text-cards` may now show a *Storm* pill at the phase strip; renewing needs Scryfall images (`browser-check --images`), not reachable from the cloud workspace.
