---
name: ci-watch
description: Wait for the GitHub Actions CI run of the current commit and get a compact result (step status, timings, only the relevant error lines). Use after every push to a phase branch or main, instead of polling gh by hand.
---

# ci-watch

Java cannot be compiled in the Claude cloud workspace (Maven Central is blocked), so CI is the build. This skill replaces the manual loop "find run → poll status → dump log → grep errors".

## Steps

1. Push first (to `main` only after the owner agreed; phase branches per `CLAUDE.md`).
2. Run in the foreground with a long timeout (the run usually takes 2–3 minutes, the end-to-end game test gives up after 4):

   ```bash
   cd <repo> && .claude/skills/ci-watch/ci-watch.sh 900
   ```

   Use a tool timeout of about 600000 ms. If the tool moves it to the background, wait for the notification; don't start a second copy.
3. Read the result:
   - exit 0: all jobs green; the step timings are printed – put notable ones in the phase file's status log.
   - exit 1: failure; the error lines are printed (compiler errors, failed assertions, exceptions). Fix and push again.
   - exit 2: no run found for this commit – check the push and the workflow's `branches` filter. Expected when the commit only touched `*.md` or `planning/**` (`paths-ignore`).
   - exit 3: still running after the given seconds; the running steps are printed.
4. If the printed lines are not enough, look at one failed step only:
   `gh run view <run> -R enr-beck/forge-table --log-failed | grep -n "<pattern>" | head`, never dump the whole log.

## Expected time per step (green run, Dec 2026)
- Install Forge modules into ~/.m2: ~35 s (with Maven cache)
- Gateway tests (incl. one full human-bot vs AI game): ~30 s
- AI vs AI simulation: ~15 s
- Web job: ~30 s

Gateway tests running longer than ~3 minutes usually mean a game is stuck waiting for input.
