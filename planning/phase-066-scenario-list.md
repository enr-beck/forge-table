# Phase 066 – Choose a test scenario in the browser

## Scope
`dev.sh --scenario NAME` (phases 056 and 059) fixes one board for the whole run; for the next one the owner has to stop and start everything. With 21 boards to play by hand that costs more time than the playing.

- **Option:** `./scripts/dev.sh --scenarios` switches the list on.
- **List:** on the start page, and from the guide at the table; search, steps, start.
- **Start:** the chosen board against Forge's AI at once, in its own room; other rooms stay normal.

Out of scope: boards for three or four players (scenario rooms have two seats), marking boards as played.

## Decisions
- **Setting `FT_SCENARIO_DIR` (default empty) instead of a switch:** the gateway needs the folder anyway, and a host who sets nothing offers nothing. `dev.sh` sets it relative to `apps/gateway`, as with `FT_START_STATE` (Windows paths).
- **Start state per room:** `Room.configureScenario` holds the file; `FT_START_STATE` stays the default of every room, so tests and screenshots work as before.
- **Names, not paths:** the client sends a name, the gateway compares it with the files it lists; nothing outside the folder can be opened.
- **Files with a `p2` or `p3` line are left out:** they need more seats.
- **Two kinds of boards, two folders** (owner, 2026-12-22): boards to play by hand in `scenarios/try/`, boards of the gateway tests in `scenarios/`. The list shows only the first kind; `--scenario NAME` finds both. The names keep `try-`.
- **Eight new boards combine the test boards** instead of copying each: most test boards check a single click.
- **Look:** the dialog follows the puzzle list (phase 053). A scenario starts from its row with one click; its steps open on demand.
- **Protocol:** version 58: `welcome.scenarios`, `getScenarios` / `scenarios`, `startScenario.scenario` (null = the board of `--scenario`).

## Work packages
- [x] Gateway: `ScenarioFiles`, start state per room, `FT_SCENARIO_DIR`; `ScenarioStartTest` (list, start, switch, refused names)
- [x] Protocol: both sides, fixtures, contract test
- [x] Web: `ScenarioBrowser`, tile on the start page, *Another scenario …* in the guide, *Try again* after the game; `App.test.tsx`
- [x] `dev.sh --scenarios`, `docs/development.md`, `docs/hosting.md`, `.env.example`, `CHANGELOG.md`
- [x] Scenario to try it by hand: the list itself, `./scripts/dev.sh --scenarios`
- [x] Folder `scenarios/try/`, eight new boards; `ScenarioGuideTest` checks that every board there has goal, steps and expectation
- [x] README screenshots checked: current (tile and button only appear with `FT_SCENARIO_DIR`, which the screenshot scenes do not set)
- [x] Playwright smoke test green in CI

## Status log
- 2026-12-22: Phase created and built at the owner's request. `check.sh --full` passed (591 web, 6 protocol, 311 gateway tests). In a browser with `dev.sh --scenarios` (card images off): list with 55 boards, *try-saga* started, *try-delve* from the table, page reloaded, conceded, *Try again*.

- 2026-12-22: Folder `scenarios/try/` and eight new boards: `try-cast-options`, `try-paying`, `try-triggers`, `try-chance`, `try-card-states`, `try-attack-targets`, `try-auto-pass`, `try-table-actions`. Each started from the list and its main steps clicked through in a browser (card images off). Not played: Blaze to the end, the "Now / Printed" switch, the extra turn itself, comparing with auto-pass switched off.

- 2026-12-22: Two weak spots found with the new boards fixed (owner). Divided damage: `distribute` says the least per target (`least`, protocol 59, because 58 is on main); the dialog starts with it and *Confirm* waits for the whole total. "You may" triggers: the gateway adds the trigger's text from Forge to the question (`JsonGuiRemote.withTriggerText`); Forge leaves it out with `UI_DETAILED_SPELLDESC_IN_PROMPT` on, and switching that off would shorten the target and payment prompts.

- 2026-12-22: First feedback from playing the boards (owner). The stack starts open, also with only your own items (it started closed since phase 047); it can still be folded. The scenario texts are English, so their headings (*Scenario*, *Try*, *Expected*) are English in the German client too. Tried in a browser with `try-storm`. README screenshot `text-cards` renewed (own stack with the new arrow); the others are current.

- 2026-12-22: Stack texts without Forge's card ids, card names underlined (owner): `game/stackText.ts`, web only. Tried in a browser with `try-storm`; screenshot `text-cards` renewed.

- 2026-12-22: Draft and sealed lobby (owner): players and settings side by side, as wide as the start page; the number of seats moved above the list of players and is applied at once.

- 2026-12-22: *Auto* pays emerge and offering costs (owner, `try-alternative-cost`): Forge forgets the chosen creature when it checks whether Auto can pay; `PaymentInfo.payWithAuto` works around it, tested in `ScenarioCommonTest` (red without it). `forgeStillCannotAutoPayAfterASacrifice` notices when Forge has fixed it; that every workaround gets such a test is now a rule in `CLAUDE.md` section 1 (owner). README screenshots current apart from the two below.

- 2026-12-22: The two older workarounds for Forge bugs have their watching test too (owner's rule): `ForgeBugsTest` for the four puzzles Forge cannot set up (a working puzzle as control) and for the Flashback recursion of its AI. The recursion needs two *Flashback* in the graveyard, not one as phase 042 says.

## Open items
- Found while trying the new boards, not fixed:
  - A battle that starts on the board asks for the order of its two entering effects first.
- The owner tries it on his Windows machine.
- Renew the README screenshots `colours` and `stack-and-preview` there (`doc-images.sh`, needs card images from Scryfall): their stack still shows the card ids and no underlined names.
