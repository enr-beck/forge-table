---
name: ci-watch
description: Wait for the GitHub Actions CI run of the current commit and get a compact result (step status, timings, only the relevant error lines). Use after every push to a phase branch or main, instead of polling gh by hand.
---

# ci-watch

CI is the build that counts for Java. In the Claude cloud workspace Maven works only through a mirror (`CLAUDE.md`, last section), and the result still needs a green CI run.

## Steps

1. Push first (to `main` only after the owner agreed; phase branches per `CLAUDE.md`).
2. Run in the foreground with a long timeout (the run usually takes about 5 minutes, the end-to-end game test gives up after 4):

   ```bash
   cd <repo> && .claude/skills/ci-watch/ci-watch.sh
   ```

   Use a tool timeout of 600000 ms; the script stops by itself after 540 s. If the tool moves it to the background, wait for the notification; don't start a second copy.
3. Read the result:
   - exit 0: all jobs green; the step timings are printed – put notable ones in the phase file's status log.
   - exit 1: failure; the error lines are printed (compiler errors, failed assertions, exceptions). Fix and push again.
   - exit 2: no run found for this commit – check the push and the workflow's `branches` filter. Expected when the commit only touched `*.md`, `planning/**` or `decks/**` (`paths-ignore`).
   - exit 3: still running after the given seconds; the running steps are printed. Run the script again to keep waiting.
4. If the printed lines are not enough, look at one failed step only:
   `gh run view <run> -R enr-beck/forge-table --log-failed | grep -n "<pattern>" | head`, never dump the whole log.

## Expected time per step (green run, Dec 2026)
- Install Forge modules into ~/.m2: ~35 s (with Maven cache)
- Gateway tests (3 JVMs, incl. 5 fuzz games): ~4 min
- AI vs AI simulation: ~15 s
- Web job: ~30 s

Gateway tests running longer than ~7 minutes usually mean a game is stuck waiting for input.
