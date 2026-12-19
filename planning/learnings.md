# Learnings (environment problems)

Read at the start of every session. Format: problem – cause – workaround.

## 2026-12-18 · Maven Central blocked in the Claude cloud workspace
- **Problem:** `mvn … install` fails immediately: `Unresolveable build extension: wagon-ftp:3.5.3` / `repo.maven.apache.org: Name or service not known`.
- **Cause:** the cloud workspace's network policy does not allow `repo.maven.apache.org` (proxy answers 403). The npm registry and GitHub are reachable.
- **Workaround:** don't retry. Java is built in GitHub Actions (CI) and locally by the owner. In the cloud workspace only: compile dependency-free Java classes with plain `javac`, check Forge signatures with `grep` against `vendor/forge`, build and test TypeScript normally. For phase 003 the owner agreed to free pushes to the `phase-003` branch for CI runs.
- **Permanent fix (option):** allow `repo.maven.apache.org` in claude.ai settings (Capabilities → allowed domains).

## 2026-12-18 · Maven in the cloud workspace through repo1.maven.org (phase 010)
- **Problem:** `repo.maven.apache.org` is not reachable from the cloud workspace (see above), so Java could only be checked in CI.
- **Cause:** the network allowlist contains `repo1.maven.org` (the same Maven Central content) but not `repo.maven.apache.org`.
- **Workaround:** a mirror in `~/.m2/settings.xml` (outside the repo, per session):
  `<settings><mirrors><mirror><id>central1</id><mirrorOf>central</mirrorOf><url>https://repo1.maven.org/maven2</url></mirror></mirrors></settings>`
  Then `git submodule update --init --depth 1 vendor/forge`, `./scripts/build-forge.sh` (~70 s) and all Maven commands work, including gateway tests and `exec:exec@gateway`. Still verify via CI before merging.

## 2026-12-18 · Clone the Forge submodule shallow
- `git submodule add --depth 1 …` takes ~15 s. A full clone with history is much larger and unnecessary.

## 2026-12-18 · JDK version
- Forge compiles with `<release>17</release>` (root `pom.xml`). The gateway uses the same. A newer JDK (e.g. 21) works locally too.

## 2026-12-18 · Forge POMs with `${revision}` unusable as a dependency
- **Problem:** `mvn test` in the gateway: `Could not find artifact forge:forge:pom:${revision}`.
- **Cause:** Forge uses Maven "CI-friendly versions" (`<version>${revision}</version>`) without `flatten-maven-plugin`. The POMs installed into `~/.m2` keep the placeholder literally; Forge's own build doesn't notice, other projects do.
- **Workaround:** `scripts/build-forge.sh` replaces `${revision}` in the installed POMs after `install` (only in `~/.m2`, `vendor/forge` stays unmodified). Path to the local Maven repo can be changed with `FT_MAVEN_LOCAL_REPO`.

## 2026-12-18 · Headless GUI needs a real "GUI thread"
- **Problem:** human vs AI over the gateway froze at the first question (play or draw); OK clicks had no effect. AI vs AI (phase 002) worked.
- **Cause:** `InputSyncronizedBase.awaitLatchRelease()` calls `FThreads.assertExecutedByEdt(false)`: the game thread must not be the GUI thread. Our first `HeadlessGuiBase.isGuiThread()` returned `true` for every thread, so the game thread threw `IllegalStateException` silently as soon as it waited for human input.
- **Workaround:** `HeadlessGuiBase` runs one dedicated daemon thread as GUI thread, with the same semantics as `forge.GuiDesktop` (`invokeInEdtNow` = run here, `invokeInEdtLater` = queue, `invokeInEdtAndWait` = queue and wait, `isGuiThread` = "am I that thread").

## 2026-12-18 · Local Windows machine: Maven not via winget, Java 8 first on PATH
- **Problem:** `scripts/build-forge.sh` fails with `mvn: command not found`; `java -version` reports 1.8.
- **Cause:** winget has no Apache Maven package. An old Java 8 sits before JDK 17 on `PATH` (`JAVA_HOME` already points to Liberica JDK 17).
- **Workaround:** Maven 3.9.16 unpacked from the official Apache binary zip (SHA-512 checked) to `C:\Users\User\tools\apache-maven-3.9.16`. In Git Bash before any Maven command:
  `export JAVA_HOME="/c/Program Files/BellSoft/LibericaJDK-17"; export PATH="$JAVA_HOME/bin:/c/Users/User/tools/apache-maven-3.9.16/bin:$PATH"`
  With that, `./scripts/build-forge.sh` installs the Forge modules into `~/.m2` without problems.

## 2026-12-18 · Windows: stopping `mvn exec:exec@gateway` leaves Java running
- **Problem:** after stopping the Maven process, port 8080 is still taken.
- **Cause:** `exec:exec` starts the gateway as a separate `java.exe` child process; on Windows killing Maven does not kill that child.
- **Workaround:** find and stop the process on the port: PowerShell `Get-NetTCPConnection -LocalPort 8080 -State Listen | % { Stop-Process -Id $_.OwningProcess }`.

## 2026-12-18 · Local Windows machine: no Python, use Node for helper scripts
- **Problem:** `python - <<'EOF' …` fails; Windows only offers the Microsoft Store alias ("Python wurde nicht gefunden").
- **Cause:** Python is not installed on the owner's machine. Node (v24) is, because of the npm workspaces.
- **Workaround:** small file changes with the Edit tool; for scripted changes across several files use `node -e` or a `.mjs` file in the scratchpad, not Python.

## 2026-12-18 · npm on Windows drops `"peer": true` lines from package-lock.json
- **Problem:** after `npm install` on the owner's machine, `package-lock.json` shows ~29 removed `"peer": true` lines.
- **Cause:** a different npm version writes the lockfile slightly differently; no packages are added or removed.
- **Workaround:** harmless, `npm ci` in CI accepts it. Check with `git diff package-lock.json | grep '^-'` that only such lines go; revert the lockfile if nothing else changed.

## 2026-12-18 · Playwright on Windows
- `npx playwright install chromium` once (~140 MB to `%LOCALAPPDATA%\ms-playwright`). The `webServer` entries start the gateway through Maven, so the shell needs Maven and JDK 17 on `PATH` (see the Windows entry above).
- Unlike stopping `mvn exec:exec` by hand, Playwright kills the whole process tree: no Java process is left on port 8080 afterwards.

## 2026-12-18 · Pinning Forge to a release tag
- **Update the submodule:** `cd vendor/forge && git fetch --depth 1 origin tag forge-X.Y.Z && git checkout forge-X.Y.Z`, then set `forge.version` in `apps/gateway/pom.xml` to `X.Y.Z` and run `./scripts/build-forge.sh`. List tags without a full fetch: `git ls-remote --tags --refs https://github.com/Card-Forge/forge.git | sort -t/ -k3 -V | tail -3`. Do not run `git fetch --tags` in the shallow submodule: it pulls history and hangs for minutes.
- **Version:** a release tag has the literal version (`2.0.16`) in all POMs, not `${revision}`; `build-forge.sh` handles both.
- **Behaviour difference 2.0.16 vs. master (Dec 2026):** `ProtocolGuiGame.setGameView` sends the view immediately, and `HostedMatch` calls it before `setOriginalGameController`. So the GUI has no current player yet; the gateway skips that push (`JsonGuiRemote`: no `state` while `projector.you()` is null).
- **Always `mvn -q clean test` after changing `forge.version`.** Without `clean`, Maven reused classes compiled against the old Forge, so local tests passed while CI failed to compile (`ProtocolMethod.confirmWithCards`/`showPlanarDiceResult` exist only after 2.0.16).
- **Check `ProtocolMethod` signatures, not only names:** the gateway reads arguments from `Object[]`, so a changed parameter list compiles but breaks at run time. Compare with `diff <(git -C vendor/forge show OLD:forge-gui/src/main/java/forge/gamemodes/net/ProtocolMethod.java | grep -E "^\s+[a-zA-Z]+\s*\(Mode") <(grep -E "^\s+[a-zA-Z]+\s*\(Mode" vendor/forge/forge-gui/src/main/java/forge/gamemodes/net/ProtocolMethod.java)`.

## 2026-12-18 · Cloudflare Quick Tunnel: new address is "not found" at first
- **Problem:** right after `cloudflared` prints `https://….trycloudflare.com`, `curl` reports `Could not resolve host`, although the tunnel is registered.
- **Cause:** the new name appears in public DNS only after a while: between 2–3 and about 7 minutes in three tries (Google, Cloudflare and Quad9 resolvers all answered NXDOMAIN before), possibly slower after several tunnels in a row. Negative answers for `trycloudflare.com` are cached only 60 s (SOA), so an early lookup does no lasting harm.
- **Workaround:** `scripts/host.sh` prints the address at once and then checks for up to 10 minutes (DNS-over-HTTPS, `curl --doh-url https://cloudflare-dns.com/dns-query`, independent of local caches) and reports "reachable now". To test a tunnel before local DNS knows it: `curl --resolve <host>:443:<ip>` with an IP from `nslookup <host> 8.8.8.8`.
- `cloudflared` logs `ERR Failed to initialize DNS local resolver … i/o timeout` on this machine; harmless, the tunnel works.

## 2026-12-18 · Background Bash ignores SIGINT
- `kill -INT` to a script started with `&` does nothing: non-interactive bash ignores SIGINT for background jobs. To test the cleanup of `scripts/host.sh`, send `kill -TERM`; Ctrl+C in a real terminal works.

## 2026-12-18 · Windows: "LF will be replaced by CRLF" warnings
- **Problem:** almost every `git add` printed `warning: in the working copy of '…', LF will be replaced by CRLF`; a protocol fixture test failed locally because the fixtures were checked out with CRLF.
- **Cause:** `core.autocrlf=true` on the owner's machine: the repo stores LF, the checkout used CRLF, and files written by tools with LF did not match.
- **Fix:** `.gitattributes` with `* text=auto eol=lf` – LF in the repo and in every checkout, whatever `core.autocrlf` says. Existing CRLF files were checked out again once (delete, `git checkout -- <file>`). Check with `git ls-files --eol | awk '{print $2}' | sort | uniq -c` (only `w/lf` expected).

## 2026-12-19 · Testing next to the owner's running dev servers
- Maven in `apps/gateway` rebuilds `target/classes` under a running gateway: copy `apps/gateway` (`src`, `pom.xml`), `packages/protocol`, `decks` and `.env.example` to the scratchpad and run Maven there with `FT_FORGE_ASSETS_DIR` set to the real `vendor/forge/forge-gui`.
- A second Vite dev server in the same project is refused (`vite:command-lock`): build with `npx vite build --outDir <scratchpad>/web` and serve it from a second gateway (`FT_PORT`, `FT_WEB_DIR`, `FT_ALLOWED_ORIGINS`).
- German Windows: `netstat` prints "ABHÖREN", not "LISTEN"; find processes on a port with PowerShell `Get-NetTCPConnection`.

## 2026-12-18 · Hanging gateway tests
- **Problem:** a vs-AI test hung for many minutes (game thread waiting for input, test bot waiting for a message that never came); `mvn test` only ended when the JVM was killed by hand.
- **Cause:** the test bot reacted only to `buttons`; when Forge dropped a click without new buttons, or a request could not be answered, nobody moved. Only the 240 s game timeout would end it, per test.
- **Tools now in place:** `TestClient` fails after 5 s without any server message during a game (`STALL`; longest normal gap measured ~1.5 s, printed as `MAXGAP` to stderr) and prints the stacks of Forge's `Game-*` and the `seat-actions-*` threads to stderr; surefire kills a test JVM after 15 min (`forkedProcessTimeoutInSeconds`). The vs-AI games are written to `apps/gateway/target/vs-ai-transcript.jsonl` and `vs-ai-active-transcript.jsonl`, one message per line, the bot's own messages as `{"type":"_sent",…}` – read them with a small `node -e` script instead of guessing.
- **Forge race with instant clicks:** Forge shows inputs on the GUI thread, while remote clicks run on another thread (the gateway's seat thread; Forge's own `GameServerHandler` also uses a background thread). A click within microseconds of the buttons can hit a half-shown input: an instant *Auto* paid the mana but left `InputPayMana` waiting forever. People never click that fast; the active test bot therefore waits 50 ms of quiet before acting (`TestClient.QUIET`). **Update (phase 008):** the race was real in CI (`PhaseStopsTest`, ConcurrentModificationException in `DeltaSyncManager.collectDeltas`, roughly 1 run in 3–8 on GitHub, never locally on 16 cores). Three threads walk the game graph: game thread, GUI thread (Forge queues the prompt display there with `invokeInEdtLater`, then parks) and the click thread. Fix: `InputGate` – clicks run only while the game thread is parked in `awaitInput` and after an empty `FThreads.invokeInEdtAndWait` has drained the GUI thread; the game thread resumes only after the click. `QUIET` stays as an extra margin. **Follow-up:** a seat's actions run one after the other, so a late click (no prompt open, e.g. the opponent has priority) waiting in the gate also held up a concede behind it, and a running room never expires. Waiting for "the next prompt" was wrong in general: a double click on *OK* confirmed two prompts, and *Cancel* during auto-pass (`InputLockUI.selectButtonCancel` ends the yield) came too late. Now `Seat.act` remembers Forge's current `Input` object on arrival (`InputQueue.getInput()`, a new object per prompt) and the click runs only while that input is still current; otherwise it is dropped silently. Tests: `RoomGameTest` (`concedeIsNotHeldUpByALateClick`, `doubleClickOnOkAnswersOnlyOnePrompt`, `cancelStopsAutoPassWhileTheOpponentHasPriority`).
- Run long Maven test runs with output to a file in the background, not piped through `grep` in the foreground (the pipe shows nothing until the end).

## 2026-12-18 · CI did not run on Claude session branches
- **Problem:** `ci-watch` found no run for a commit pushed to `claude/project-thread-…`.
- **Cause:** `.github/workflows/ci.yml` only listed `main` and `phase-*` under `push.branches`.
- **Fix:** `claude/**` added to the push filter. With an open PR from such a branch, each push started two runs (push and `pull_request`); the `pull_request` trigger was therefore removed – the push run shows on the PR. Since 2026-12-19 the trigger is back for PRs from forks only (an `if` on each job; for PRs from our own branches the jobs are skipped). Docs-only commits (`**.md`, `planning/**`) start no run at all (`paths-ignore`).

## 2026-12-19 · Gateway game tests failed with some shuffles
- **Problem:** `SelectionCombatTest.activeBotAttacks` failed with seed 617537993 ("the bot's attack never showed up as combat"), `BlockTest` with seed 202 ("stalled … waiting for 'prompt'"), `AutoPayTest` with seed 631278847 (loses before the echo cost is due). Every run had a random seed, so CI could fail at any time.
- **Cause:** the draw, not a race. With 617537993 the bot draws only lands and burn, no creature, and dies in turn 10 without ever attacking; with 202 the defender draws no land and dies in turn 12 before it can block. The end of the game then looks like a stall. Found by printing turn, hand and battlefield per state from the transcript.
- **Fix:** the tests use one fixed seed (`TestSeed`, 101). `-Dtest.seed=random` still tries other shuffles; before blaming the gateway for a failure there, check what the bot drew. A Forge update can change the shuffles: if a game test then fails for lack of cards, choose another default.
- **Follow-up (after 0.1.0):** a fixed seed alone is not enough. Forge has one random generator per JVM, and the AI and the GUI thread draw from it at times that depend on thread timing, so the same seed can still shuffle differently on a slower CI machine. 15 runs with other seeds found three more tests that needed lucky draws (`SelectionCombatTest`, `CombatDamageTest`, `FaceDownTest`). Rule for game tests: build the decks and bot settings so that the awaited situation comes **whatever the shuffle** (one-mana creatures, `attacks = false` for the side that must not win early, wait for the state that the next step needs before letting the other side act, assertions that allow public information such as a discarded copy). Check a new game test with a few seeds: `for s in 1 2 3 4 5; do mvn -q test -Dtest=MyTest -Dtest.seed=$s 2>&1 | tail -3; done`.
- **Silent waits:** a test that lets a background thread play a bot (`await("never", …)`) and swallows its `AssertionError` must also stop waiting when that thread ends; otherwise a stall turns into the full 240 s `GameHarness.timeout()` with no hint (`AutoYieldTest` with seed 6). Several such waits in one run look like a hung CI step. Pass the thread's error on, as `AutoYieldTest.waitForHold` does.

## 2026-12-19 · The gateway tests that hung in CI (run 50390860769)
- **Problem:** the step ran for almost 5 minutes without output until it was cancelled (normal then: 40 to 60 s).
- **Findings:** not reproduced: 8 full runs of that commit, limited to 2 CPUs, all ended (3 failed in `MinIntervalLimiterTest`, fixed later in 94b0d6b). That commit had the first `InputGate`, in which a late click blocked the seat's later actions, also a concede (fixed in ec6099c and 957e6b2). This fits a test waiting for its time limit, but is not proven. No hang in CI since.
- **Now in place, so that the next hang names itself:** JUnit stops every test after 5 minutes and reports it (`src/test/resources/junit-platform.properties`; a thread per test, because a thread in `join()` ignores interrupts), `TestClient` no longer waits for a send without a limit, surefire kills the JVM after 10 minutes, the CI jobs end after 20. The `gateway-tests` artifact has the full output.

## 2026-12-19 · typescript-eslint and TypeScript 7
- **Problem:** typescript-eslint accepts TypeScript below 6.1 only; the repo compiles with 7.
- **Cause:** TypeScript 7 is the native compiler, without the JavaScript API that typescript-eslint uses.
- **Workaround:** both side by side, as Microsoft describes: the package name `typescript` is TypeScript 6 (`npm:@typescript/typescript6`, its command is `tsc6`), `@typescript/native` is TypeScript 7 (command `tsc`, used by `typecheck` and `build`). Back to one package once typescript-eslint supports 7.

## 2026-12-19 · Playwright browser version in the Claude cloud workspace
- **Problem:** `npx playwright test` fails with `Executable doesn't exist at /opt/pw-browsers/chromium_headless_shell-1260/…`.
- **Cause:** the repo pins a newer Playwright than the Chromium pre-installed in the cloud workspace (build 1243).
- **Workaround:** a temporary config next to `playwright.config.ts` that sets `use.launchOptions.executablePath: "/opt/pw-browsers/chromium"` (`import base from "./playwright.config.ts"; export default { ...base, use: { ...base.use, launchOptions: { executablePath: "/opt/pw-browsers/chromium" } } };`), run with `-c`, delete afterwards. Do not run `playwright install`.

## 2026-12-19 · CI: "No plugin found for prefix 'spotless'"
- **Problem:** the gateway job failed in the formatting step after 6 minutes without output (run 50435038952), although the plugin is in `apps/gateway/pom.xml` and the formatting was not the problem.
- **Cause:** Maven could not load the plugin, most likely a network problem with Maven Central (`-q` hides the details). It had to download it in every run despite a cache hit: the gateway and e2e jobs had the same cache key, e2e ended first and saved its cache without Spotless, and the gateway job's save was refused ("Unable to reserve cache").
- **Fix:** the gateway job has its own key (`cache-dependency-path` in `ci.yml`). If it happens again, rerun the job: `gh run rerun <run> --failed`.
