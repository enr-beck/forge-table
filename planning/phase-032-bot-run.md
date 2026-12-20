# Phase 032 – Bot run with the sample decks

## Scope
The game tests play almost only the two simple decks (Red Aggro, Green Stompy), so most dialogs and card kinds of the
26 sample decks have never gone through the gateway in a test. A bot plays them all and reports what goes wrong.

- **Bot run:** a bot plays each sample deck against Forge's AI through the real WebSocket, choosing at random among what Forge offers.
- **Findings:** hangs, exceptions, refused replies, dialogs without usable options, raw placeholders in texts, hidden cards that show.
- **Fixes:** errors of the gateway; errors of Forge itself are only written down.

Out of scope: look and handling of the client (afterwards a few games with `browser-check`), games between two people, drafts.

## Decisions
- **Program, not test class:** `BotRunMain` (test code) runs by hand (`exec:exec@bot-run`), so the test suite and CI stay fast. What it finds gets a normal small test.
- **Random bot:** `RandomBot` next to `TestClient`, which stays as it is for the scripted tests. It knows no rules; a game of more than 40 turns is conceded and is no error.
- **Harmless opponent:** every second game is against 30 Plains + 30 Ornithopter: the bot plays badly and otherwise dies before its expensive cards come up.
- **Several open inputs:** `InputGate` keeps a stack of the inputs Forge waits for. Paying by hand with a source that asks back opens a second input over the payment, on another thread of Forge's; the gate remembered only one and forgot the payment.
- **"Any number" in `order`:** a negative remaining count from Forge means no limit (as in Forge's own `DualListBox`). Without an answer Forge gets the fewest cards allowed instead of null, which crashed it.
- **Order dialog:** starts empty if no item is needed, so confirming a surveil at once puts nothing in the graveyard.
- **Protocol:** unchanged.

## Work packages
- [x] `RandomBot`, `MessageChecks`, `BotRunMain`, Maven execution `bot-run`
- [x] Run with all 26 decks, list of findings
- [x] Fix the findings in the gateway, each with a test
- [x] `docs/development.md`, `CHANGELOG.md` (if visible to users)
- [x] README screenshots checked, renewed if outdated (`CLAUDE.md` section 9)

## Status log
- 2026-12-19: Phase created (as 030; renumbered, as 030 and 031 were taken on `main` meanwhile).
- 2026-12-19: First run, 104 games: 14 stalled while paying by hand (fixed, `InputGateTest`). Second run, 107 games with other seeds: that stall is gone; surveil 2 could not be answered (fixed, `SurveilTest`, client test). All visible opposing hand cards had been revealed by an effect or returned from the battlefield. Findings in Forge itself: `learnings/gateway-tests.md`.

- 2026-12-19: Third run, 54 games with other seeds: no hang; the one stuck game was the bot, which never took a refused block back (fixed, replayed). browser-check: surveil 2 and paying by hand with *Starting Town* (question, rest of the cost, *Cancel*) work in the client. `check.sh full`: web green (333 tests); Java once 158 of 159 (see open items), then 159 of 159. Screenshots current for this phase: no README image shows the order dialog.

## Open items
- `AiTipsTest.aTipChangesNothingAndTheGameGoesOn` failed once in a full run (4 JVMs at once), then passed 3 of 3 alone with these changes, 3 of 3 without them, and in a second full run. It stopped at `assertTrue(AiTips.mayAsk(human))`: Forge was no longer at the own main phase prompt when the test asked; solved on 2026-12-20, see `learnings/gateway-tests.md`.
- Forge's own errors (AI simulation, very many tokens) are not reported to the Forge project.
