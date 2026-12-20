---
name: check
description: Run this project's tests, typecheck, lint, formatting and fixtures with one command and compact output (one line per step, only relevant lines on failure). Use instead of hand-written mvn, vitest, eslint or prettier commands - for single test classes while working and for the full run at the end of a phase.
---

# check

Finds JDK 17 and Maven by itself (no `export JAVA_HOME` needed). If a gateway runs on port 8080, it builds Java in a temporary copy, so the running one is not disturbed.

```bash
cd <repo>
.claude/skills/check/check.sh java BlockTest                  # one class; several: BlockTest,AutoPayTest
.claude/skills/check/check.sh java BlockTest -Dtest.seed=202  # other shuffles
.claude/skills/check/check.sh web src/game/reducer.test.ts    # Vitest file(s) + typecheck + lint of the client
.claude/skills/check/check.sh protocol                        # after changing messages: fixtures, contract, hidden info
.claude/skills/check/check.sh fix                             # format Java and TypeScript (changes files)
.claude/skills/check/check.sh quick                           # all of full except the game tests (what scripts/check.sh runs)
.claude/skills/check/check.sh full                            # end of a phase
```

- While working: only `java <Class>` or `web <file>`. `full` once at the end.
- `java` without a class and `full` play whole games (full: ~90 s on the owner's machine, the Java suite in 4 JVMs from 12 cores on): tool timeout 600000 ms. Do not pipe the output, it is already short.
- Exit 0 = all ok. On `FAIL` the relevant lines follow; only if they are not enough, `grep -n` in the log named there.
- A game test stalled (`STALL`): transcripts are in `target/*.jsonl` of the gateway directory (or of the copy named in the note); read `planning/learnings/gateway-tests.md`.
- Not covered: the web build, the AI simulator and the Playwright smoke test (`browser-check` runs that one, CI runs all three).
