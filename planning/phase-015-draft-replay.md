# Phase 015 – Draft replay in the browser

## Scope
A downloaded pick log could only be replayed on the command line (`exec:exec@draft-replay`), which prints the pools but not the packs. Friends want to look back at a draft: what was in each pack, what everyone took, how the pools grew.

- **Gateway:** replays an uploaded pick log with Forge (`DraftEngine.replay`) and answers with every seat's pack at every step plus the cards (with images).
- **Web:** "Replay a draft" on the start screen: open a pick log file, step through the draft pick by pick (buttons, slider, arrow keys), choose the seat to follow, see its pack with the picked card marked, what every seat took in this step, and the pool so far.

Out of scope: replaying sealed (no pick log), deck building or playing from a replay, sharing a replay by link.

## Decisions
- **Gateway replays, not the browser** (owner's choice on 2026-12-19): the log holds only card names, so packs and images need Forge. Rebuilding the packs in the browser would mean passing rules there (CLAUDE.md §1).
- **One answer for the whole draft:** cards once in a table, packs as indices into it (8 seats × 45 steps would otherwise repeat each card many times). The browser only pages through it.
- **Picked cards are marked by position in the step's pack:** the gateway translates the log's per-pick index (which counts in the pack as it was at that pick, so it shifts after an extra pick in the same step) into a position in the pack shown for the step.
- **Hidden information:** a replay shows every pack. A log names a seed, and a draft or sealed pod still in its lobby or drafting with that seed is refused (`replay_running`), so nobody can replay a running draft from its seed. After the draft the log is sent to all players anyway.
- **Different Forge version:** the gateway compares the replayed picks with the log and reports the first difference; the browser shows a warning but still shows what Forge replayed.
- **Limits:** the log arrives in one message (`FT_MAX_MESSAGE_BYTES`, 64 KiB fits 8 seats × 45 picks). At most `FT_MAX_DRAFT_REPLAYS` replays run at once (default 2), each on its own thread so the connection stays responsive; more → `replay_busy`.
- **Protocol:** version 19 (16–18 went to phases 017–019, merged first): new `replayDraft` (client) and `draftReplay` (server) with `DraftReplay`, `DraftReplayStep`, `DraftReplaySeatPack`. Both sides + fixtures + contract test.

## Work packages
- [x] Gateway: `DraftEngine` step listener, `DraftReplays` (limit, running-seed check, background thread), `Session` dispatch + JUnit tests
- [x] Protocol: `packages/protocol` and `forgetable.gateway.protocol`, fixtures, contract test
- [x] Web: replay screen, file loading, stepping; texts in `i18n/de.json` and `en.json`, colours via `theme.css`; Vitest
- [x] Docs: `docs/playing.md`, `docs/development.md`, `docs/hosting.md` (new setting, errors), `.env.example`, README feature line
- [x] Version, `CHANGELOG.md`

## Status log
- 2026-12-19: Phase created. Owner chose the gateway variant (packs and images) over a web-only list of picks.
- 2026-12-19: Done on branch `claude/project-thread-m7mkft`. `DraftEngine.StepListener` reports each step's packs; `DraftReplayer` turns them into `DraftReplay` (cards once, packs as indices, picked positions); `DraftReplays` checks the log, refuses seeds of pods in lobby/drafting, limits parallel replays and runs each on its own thread. Tests: `DraftReplayerTest` (every pack and pick of a 4-seat draft, pools, first difference, extra picks, broken logs), `DraftPodTest.replayIsRefusedWhileTheDraftRunsAndShowsAllPacksAfterwards`; Vitest `replay.test.ts`, `ReplayScreen.test.tsx`, App flow. A full 8-seat FDN log (336 picks) is 37 KB pretty-printed, about 25 KB as sent; Forge replays it in well under a second. Checked in Chromium against a real gateway (text cards).

## Open items
- Sealed replay (no pick log; the seed alone gives the pools) and sharing a replay by link: not planned.
