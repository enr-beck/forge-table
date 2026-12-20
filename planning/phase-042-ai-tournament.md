# Phase 042 – AI tournament

## Scope
Nobody knows which of the 26 sample decks Forge's AI wins most with; the simulator plays one game per start. Goal: a program that plays every deck against every other one, AI on both sides, and reports win rates.

- **Tournament:** `exec:exec@tournament` plays the games in several processes and can be stopped and continued.
- **Report:** ranking with 95% range, going first/second, game length, draws, timeouts and errors (`report.md`), deck against deck (`matrix.csv`).

Out of scope: showing results in the web client, Forge's preconstructed decks, best-of-three with sideboards, AI levels.

## Decisions
- **What it measures:** which deck Forge's AI plays best, not which deck is best.
- **Processes, not threads:** Forge has one random generator per JVM. `TournamentMain` starts `TournamentWorker` processes; each plays every n-th game.
- **After a timeout or crash** the worker process ends and is started again: Forge's game thread may still run and would disturb the next game. Such games have their own columns and do not count for the win rate.
- **First turn:** Forge's coin flip, recorded per game; the seats swap every round.
- **Seeds:** made from the base seed, both deck texts and the round. A changed deck gets new games, all others are kept; more games per pairing continue a finished tournament.
- **Monte Carlo stays on:** the AI plays as in real games. Its search is limited by time, so a seed may give another game on a busy machine (`learnings/gateway-tests.md`), and too many jobs would weaken the AI. Default: 4 jobs.
- **Protocol:** unchanged.

## Work packages
- [x] Gateway: `Tournament`, `TournamentWorker`, `TournamentMain`, `TournamentReport`, Maven execution `tournament` + `TournamentTest`
- [x] Trial run, running time worked out
- [x] `CHANGELOG.md`, `docs/development.md`
- [x] README screenshots: no web client change, nothing to check
- [ ] Full tournament with all 26 decks

## Status log
- 2026-12-19: Phase created on the owner's request. `TournamentTest` and the simulator tests green.
- 2026-12-19: Trial with 6 decks, 30 games, 4 jobs: 230 s, no timeout or error; median 3 s per game, mean 11 s, longest 178 s (five-color against izzet, 51 turns, 31 MB of log from Forge's caught `StackOverflowError`; stack traces are now cut to 20 lines). Estimate for 3250 games with 4 jobs: 1 to 3 hours. Timeout, restart and continuing checked with a 2 s limit.
- 2026-12-20: Renumbered from 039 to 042: `main` took 039 (Commander) and 040 (Brawl) meanwhile, 041 (deck cards) is in progress on a branch.

## Open items
- `check.sh full` at the end of the phase.
- Full tournament: wait for the owner's go-ahead (running time).
