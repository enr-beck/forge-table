# Phase 059 – Scenario guides

## Scope
Since phase 056 `dev.sh --scenario` starts every game from a fixed board, but the owner still creates a room, picks a
deck and presses *Ready*, and nothing at the table says what the board is meant to test. The existing scenarios are
built for the gateway's bots, not for a person trying a feature.

- **Quick start:** with `dev.sh --scenario NAME` the page starts the board against the AI as soon as it connects;
  *Start scenario* on the start page plays it again.
- **Guide:** `# Goal:`, `# Try:` and `# Expect:` lines at the top of a scenario file; the table shows them in a panel
  (*Scenario* in the header toggles it), `dev.sh` prints them in the terminal.
- **Scenarios to play by hand:** nine `try-*.txt` files no test reads: crowded board, trample with several blockers,
  stack duel, control change and equipment, own planeswalker, face-down cards, end of a game, order of two replacement
  effects, combat trick after blocks. Ten more followed on 2026-12-22 (see status log).
- **Rule:** every feature that shows at the table gets a scenario to try by hand (`CLAUDE.md` section 8, `new-phase`
  template), named in the phase's closing message.

Out of scope: the scenario list in the browser with a per-room start state (backlog *Test scenarios in the browser*;
this phase prepares the format, the start message and the panel); multiplayer scenarios from the browser.

## Decisions
- **Setting `FT_SCENARIO_GUIDE` (default off):** the README screenshots (`doc-images.ts`) and `browser-check` also use
  `FT_START_STATE`, with rooms they create themselves for two players. A quick start or a panel would break those
  scenes, so both only come with the new setting, which `dev.sh --scenario` sets.
- **Guide format:** comment lines before the first game line; a line without a label continues the section above, in
  *Try* a line starting with a number starts a step. Files without labels: the whole comment is the goal, so every old
  scenario shows something. The text is English like every file in the repo and is not translated.
- **`try-` prefix** for files only meant for people: a test scenario stays as small as its test needs; changing it for
  a nicer manual board could break the test.
- **Room for the quick start** like a puzzle room: the player against Forge's AI with empty decks, ready at once.
- **Protocol:** version 55 (53 is on main, 54 taken by another open branch): `scenario` in `welcome` and `room`, `startScenario`.
  The guide is the host's own file text, sent alike to every player and spectator; it refers to no game card, so
  `HiddenInfoTest` needs no change.

## Work packages
- [x] Gateway: `ScenarioGuide` (reads the comment block), `ScenarioInfo`, `startScenario` in `RoomRegistry`/`Session`,
      `FT_SCENARIO_GUIDE` in `Config`/`GatewaySettings`/`.env.example`; `ScenarioGuideTest`, `ScenarioStartTest`
- [x] Protocol: `packages/protocol` and `forgetable.gateway.protocol`, fixtures, contract test
- [x] Web: quick start on `welcome`, *Start scenario* tile, `ScenarioGuide` panel and header button, texts in
      `de.json`/`en.json`, colours via `theme.css`; tests in `App.test.tsx` and `reducer.test.ts`
- [x] `dev.sh`: sets the setting, prints the guide, lists `Goal:` lines
- [x] Nine `try-*.txt` scenarios, each loaded once in Forge (temporary test, removed)
- [x] Rule in `CLAUDE.md` section 8 and the `new-phase` template; `docs/development.md`, `docs/hosting.md`
- [x] `CHANGELOG.md`
- [x] Ten more `try-*.txt` scenarios the owner picked from 29 ranked mechanics; the other 19 are in the backlog
- [ ] Owner plays the `try-*` scenarios and reports what does not fit
- [x] `scripts/check.sh --full` (see status log)
- [x] CI (run 50893659365, all jobs green)
- [x] README screenshots checked: current (tile and panel only appear with `FT_SCENARIO_GUIDE`, which the screenshot scenes do not set)

## Status log
- 2026-12-21: Phase created in its own worktree (`claude/phase-059-scenario-guides`, from `main`), while phase 057
  works on CI. `check.sh java ScenarioGuideTest,ScenarioStartTest,PuzzleGameTest` and `check.sh web` (reducer, App)
  green; all nine `try-*` files load in Forge with every card. `check.sh full`: 291 of 292 green; `FuzzRepeatTest`
  (same seeds, same game) differed at decision 13 while another session loaded the machine, and passed when run alone
  (phase 057 is reworking that test).
- 2026-12-21: Merged main (phases 057 and card ratings): renumbered from phase 058 to 059 (card ratings took 058)
  and protocol 54 to 55 (`protocol-version.sh`). `check.sh quick` and `check.sh protocol` green.
- 2026-12-22: First feedback on `try-combat-trick`: no priority after the own blocks, because the default stops skip
  the opponent's declare blockers step. Now the gateway never skips that step (`Seat.setPhaseStops`), and
  `buttons.autoPass` (Forge's `hasAvailableActions`) lets the client pass on there unless the player set a stop
  there (`JsonGuiRemote.isUnchosenBlockersStop`). No protocol change (field meaning widened, docs on both sides).
  New `ScenarioBlockersStopTest` (scenario `block-trick`); `PhaseStopsTest` allows that stop.

- 2026-12-22: Ten more boards to play by hand: `try-piles` (Fact or Fiction), `try-class` (Ranger Class), `try-vehicle`
  (crew), `try-named-card` (Pithing Needle, Cavern of Souls), `try-adventure-split` (Brazen Borrower, Fire // Ice),
  `try-storm` (Grapeshot), `try-voting` (Tivit), `try-delve` (Treasure Cruise), `try-alternative-cost` (emerge, Force of
  Will), `try-saga` (History of Benalia, Elspeth Conquers Death). Each was started with
  `./scripts/dev.sh --scenario <name>` and its main steps clicked through in a browser (card images off). Not played:
  the Copter's draw and discard, the second vote after combat damage, casting from the library at class level 3, the last chapter of Elspeth Conquers Death.
  README screenshots current (no change to the client).

## Open items
- Found while trying the new boards (2026-12-22), not fixed; the guides name most of them as known weak spots:
  - The scenario panel covers the opponent's avatar, so an opponent cannot be clicked as a target until it is closed.
  - *Auto* does nothing while paying an emerge cost (Elder Deep-Fiend), although it is enabled; tapping lands works.
    Cause not checked (Forge's `InputPayMana.onOk` or the gateway).
  - Piles: "Pile 1" and "Pile 2" are entries among the cards in one list; clicking a card only asks again.
  - Storm: before the targets, Forge asks for the order of five copies that all read the same.
  - Delve: one dialog with a *Confirm* per exiled card, seven in a row.
  - The menu for an adventure shows neither the name nor the cost of its spell half, the one for emerge no cost.
  - Not sent by the gateway: class level, chosen name or type, second half of adventure and split cards, power and
    toughness of a vehicle that is not crewed.
- The expectations in the `try-*` files depend on the AI (whether it blocks, counters or attacks); the steps say
  "if". Adjust the boards after the first round of playing them.
