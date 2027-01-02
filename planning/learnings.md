# Learnings (environment problems)

Index: one line per problem. Read this file at the start of every session, a topic file only when its problem comes up
(one entry: `grep -n '^## ' planning/learnings/<file>.md`, then `sed -n a,bp`).

New entry: into the topic file (format: problem – cause – workaround, heading `## YYYY-MM-DD · Title`), plus one line here.

## Claude cloud workspace → [cloud-workspace.md](learnings/cloud-workspace.md)
- Maven Central blocked: `mvn` cannot reach `repo.maven.apache.org`
- Maven works with a mirror to `repo1.maven.org` in `~/.m2/settings.xml`
- Playwright: `Executable doesn't exist at /opt/pw-browsers/…`; never run `playwright install` there (`browser-check`: `FT_CHROMIUM`)
- Whole gateway suite takes ~10 min (4 cores): `scripts/check.sh` runs only contract and hidden-info tests
- README screenshots show text cards: Scryfall needs two allowed hosts, and answers 429 when asked too fast

## Owner's Windows machine → [windows.md](learnings/windows.md)
- `mvn: command not found`, or Java 8 is used: set `JAVA_HOME` and `PATH`
- Port 8080 still taken after stopping `mvn exec:exec@gateway`
- No Python: use `node -e` or a `.mjs` file
- `package-lock.json` loses `"peer": true` lines after `npm install`: revert it
- `scripts/check.sh` runs `npm ci`, which empties `node_modules` and fails (EPERM) while `dev.sh`'s Vite runs
- Playwright: install Chromium once, the shell needs Maven and JDK 17
- `kill -INT` does nothing to a background script: use `kill -TERM`
- "LF will be replaced by CRLF" warnings, fixture test fails because of CRLF
- Testing while the owner's servers run: never build in `apps/gateway/target`, no second Vite dev server
- Git worktree in the scratchpad: no Forge assets (CI runs `HiddenInfoTest`), plain `npm ci`, never junction `node_modules`

## Owner's Mac → [macos.md](learnings/macos.md)
- What has been tried on the Mac (`build-forge.sh`, `dev.sh`, `host.sh`, `check.sh`) and what has not (the other skills)
- `build-forge.sh`: `grep: pom.xml: No such file or directory`: the submodule is not loaded
- `node -v` shows an old version although Homebrew's is new: a version manager comes first on `PATH`
- Maven uses a newer Java than 17: set `JAVA_HOME`
- BSD `sed` and bash 3.2: which spellings do not work
- Port 8080 still taken after `dev.sh` was ended without Ctrl+C

## Forge: build, version, threads → [forge.md](learnings/forge.md)
- Clone the submodule shallow
- JDK 17 or newer
- `Could not find artifact forge:forge:pom:${revision}`: run `build-forge.sh`
- Game freezes at the first question: Forge needs a real GUI thread
- **Pinning Forge to a release tag** (updating the submodule; always `mvn clean test` afterwards)
- Auto does nothing for emerge and offering: Forge forgets the sacrifice when testing the payment; `PaymentInfo.payWithAuto`
- Search shortcut `kw:` finds nothing in Forge: `CardQuery.keyword`
- `PlayerView.getHasPriority` lags: false for everybody before the first pass; use `PhaseHandler.getPriorityPlayer`
- An endless effect (huge board) cannot be stopped from outside: throw an `Error` from an event listener (`BoardGuard`, `GuardedAi`)
- "Pass until" ends without a prompt: the target phase is a skipped one; `PassUntil` lends it a stop
- German card names: `CardTranslation` switches the whole program, and *Forest* is missing; `GermanNames` reads the file itself
- Card ids identify a card, `CardView.getHiddenId` does not replace them: send ids only through `ViewProjector.cardId` (`CardIds`)
- The log names a hand card when a cast is broken off: Forge passes no card along; `GameLogFeed.isBrokenOffCast`

## Gateway tests → [gateway-tests.md](learnings/gateway-tests.md)
- **Hanging gateway tests:** `STALL`, transcripts in `target/*.jsonl`, clicks racing Forge's threads (`InputGate`)
- A game test fails with another seed: usually the draw, not a bug
- Fails by timing only: a bot with `playCards` clicks twice after a hold (`answerHeld`); "cannot create profile directory" with several JVMs
- `CommanderGameTest` 98 instead of 99 cards: the AI's random precon had two commanders (partners); count them, never assume one
- Tests hung in CI (run 50390860769): the time limits now in place
- End of a game: concede and "next game" raced Forge's game thread (Bo3 stuck, no winner); reproduce on 2 CPUs with `taskset`
- Bot run (`exec:exec@bot-run`): which findings are Forge's own or harmless
- **Start from a game state** (scenario tests): `applyToGame` in Forge's start-game hook on the game thread; state files need life lines
- FuzzTest stall with two concedes at once; *Undo* lost because an old game drew random numbers in the same JVM (`-Dforge.undo.debug=true`)
- Bot-vs-AI games repeat per seed if the bot acts only when Forge waits (`FuzzBot`); traps: the "waiting" display, no new prompt after an empty choice, *End Turn*, the AI's time-limited Monte Carlo search
- Nightly fuzz run red: a huge board (Doubling Season + Oko) never ends and starves later games in the same JVM; puzzles Forge cannot set up
- `FuzzRepeatTest` red once: the bot answered a prompt twice on a slow machine; it now asks the seat whether Forge waits (`Seat.settledPrompt`)
- Nightly fuzz run red: a lone blocker on a menace attacker the bot could not take back; counters that double (`FT_MAX_COUNTERS`)
- Nightly fuzz run red: Commander stalls because Forge asks a player who is out; *miracle* asks with an empty stack (`peekAbility` crashes)
- Nightly fuzz run red: a stall right after the board warning is Forge being slow (Doubling Season copies), not hanging (`fuzz.largeBoardStallSeconds`)
- Nightly fuzz run red three times by the bot alone: no pings on a huge board, sacrificed tokens still offered as mana, one blocker per attacker needed

## CI, TypeScript, hosting → [ci-and-tooling.md](learnings/ci-and-tooling.md)
- `ci-watch` finds no run: branch filter, `paths-ignore`
- "No plugin found for prefix 'spotless'": rerun the job
- Nightly fuzz run fails within seconds, Maven Central answers 429: rerun; the job reads CI's Maven cache
- Two TypeScript packages side by side because typescript-eslint does not support 7
- New Cloudflare tunnel address "not found" for the first minutes
