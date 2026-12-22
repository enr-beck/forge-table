# Learnings: Owner's Windows machine

Index: [learnings.md](../learnings.md). Format: problem – cause – workaround.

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

## 2026-12-18 · Background Bash ignores SIGINT
- `kill -INT` to a script started with `&` does nothing: non-interactive bash ignores SIGINT for background jobs. To test the cleanup of `scripts/host.sh`, send `kill -TERM`; Ctrl+C in a real terminal works.

## 2026-12-18 · Windows: "LF will be replaced by CRLF" warnings
- **Problem:** almost every `git add` printed `warning: in the working copy of '…', LF will be replaced by CRLF`; a protocol fixture test failed locally because the fixtures were checked out with CRLF.
- **Cause:** `core.autocrlf=true` on the owner's machine: the repo stores LF, the checkout used CRLF, and files written by tools with LF did not match.
- **Fix:** `.gitattributes` with `* text=auto eol=lf` – LF in the repo and in every checkout, whatever `core.autocrlf` says. Existing CRLF files were checked out again once (delete, `git checkout -- <file>`). Check with `git ls-files --eol | awk '{print $2}' | sort | uniq -c` (only `w/lf` expected).

## 2026-12-19 · Testing next to the owner's running dev servers
- The skills `check` and `browser-check` do all of this themselves; the rest is for doing it by hand.
- `spotless:check` reports every file in such a copy (expects CRLF), because `.gitattributes` is missing there: run it in the repo, it does not touch `target/classes`.
- Maven in `apps/gateway` rebuilds `target/classes` under a running gateway: copy `apps/gateway` (`src`, `pom.xml`), `packages/protocol`, `decks` and `.env.example` to the scratchpad and run Maven there with `FT_FORGE_ASSETS_DIR` set to the real `vendor/forge/forge-gui`.
- A second Vite dev server in the same project is refused (`vite:command-lock`): build with `npx vite build --outDir <scratchpad>/web` and serve it from a second gateway (`FT_PORT`, `FT_WEB_DIR`, `FT_ALLOWED_ORIGINS`).
- German Windows: `netstat` prints "ABHÖREN", not "LISTEN"; find processes on a port with PowerShell `Get-NetTCPConnection`.

## 2026-12-21 · Git worktree in the scratchpad: no Forge assets, npm ci empties linked node_modules
- Problem: a worktree for another branch (e.g. to merge main into a PR while the owner's repo has uncommitted work) has an empty `vendor/forge` (submodules are not checked out), so `HiddenInfoTest` and every game test fail with "Forge assets not found". Junctions from the worktree's `node_modules` to the repo's did harm: `node_modules/@forge-table/*` then point at the repo's old `packages/protocol` (typecheck errors), and when `scripts/check.sh` ran `npm ci` in the worktree, npm emptied the repo's `apps/web/node_modules` and `packages/protocol/node_modules` through the junctions.
- Cause: npm workspaces link `@forge-table/*` by path; `npm ci` deletes every `node_modules` folder it finds, following junctions. `FT_FORGE_ASSETS_DIR` does not reach the test JVM started by `check.sh`, and linking `vendor/forge` is blocked by a deny rule.
- Workaround: run a plain `npm ci` in the worktree (about 15 s), never junction `node_modules`. Run `check.sh quick` there and accept that only `HiddenInfoTest` fails for the missing assets; push and let CI (`ci-watch`) run it with the submodule. Remove a worktree with `git worktree remove --force` only after removing any junction inside it with `cmd //c rmdir` (removes the link, not the target).

## 2026-12-22 · `scripts/check.sh` empties `node_modules` while the owner's dev server runs
- Problem: after `scripts/check.sh`, format, lint, typecheck and Vitest fail with "vitest ist entweder falsch geschrieben…"; `node_modules` holds only a few folders, `.bin` is gone.
- Cause: `scripts/check.sh` runs `npm ci` when `package-lock.json` is newer than `node_modules/.package-lock.json` (e.g. after a merge touched the lock). `npm ci` deletes `node_modules` first, then fails with `EPERM` on `@rolldown/binding-win32-x64-msvc/*.node`, which the running Vite dev server (`dev.sh`) keeps open. The npm log in `%LOCALAPPDATA%/npm-cache/_logs` shows it.
- Workaround: before `scripts/check.sh` on the owner's machine, check for a Vite on port 5173 (`Get-NetTCPConnection -LocalPort 5173 -State Listen`); if one runs, use `.claude/skills/check/check.sh quick` instead (no install step). Repair: the owner stops `dev.sh`, then `cd <repo> && npm ci`.
