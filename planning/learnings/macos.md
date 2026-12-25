# Learnings: Owner's Mac

Index: [learnings.md](../learnings.md). Format: problem – cause – workaround.
Set-up: `docs/development.md`, "Development on a Mac".

**Status 2026-12-25:** `build-forge.sh`, `dev.sh` and `scripts/check.sh` (with the skill `check`) work on the owner's Mac (Apple processor). Not tried there yet: `host.sh` and the other skills; those were only adapted from reading the scripts and testing on Linux.

## 2026-12-24 · Maven uses a newer Java than 17
- **Problem:** `mvn -version` shows a Java newer than 17, although JDK 17 is installed.
- **Cause:** Homebrew's Maven brings its own, newest OpenJDK and uses it when `JAVA_HOME` is not set.
- **Workaround:** `export JAVA_HOME="$(/usr/libexec/java_home -v 17)"` (in `~/.zshrc`). `use_java_and_maven` in `scripts/lib.sh` does it for the scripts.

## 2026-12-24 · BSD tools and bash 3.2
- **Problem:** a script that works on Windows and Linux finds nothing or stops on the Mac.
- **Cause:** macOS ships BSD `sed` and `grep` and bash 3.2. GNU spellings such as `\|`, `\t`, `\x1b` in `sed` are not portable; `mapfile` and `nproc` are missing.
- **Workaround:** `sed -E` for alternatives, control characters through `printf`; `lib.sh` provides `nproc`.
- **Open:** `.claude/skills/check/check.sh` (Claude may not edit it) still uses `\x1b` and `\r` in `sed`. That concerns only the text it prints, not whether a check passes.

## 2026-12-24 · Port 8080 still taken after `dev.sh`
- **Problem:** `dev.sh` ended by `kill` instead of Ctrl+C left Maven and the gateway running (seen on Linux).
- **Cause:** `stop_tree` stopped only the subshell around Maven, and `stop_port` works only on Windows.
- **Fix:** `stop_tree` now stops all descendants. If a port is still taken: `lsof -ti tcp:8080 -sTCP:LISTEN | xargs kill`.

## 2026-12-25 · `build-forge.sh`: "grep: pom.xml: No such file or directory"
- **Problem:** the first run after cloning stops with this message.
- **Cause:** cloned without `--recurse-submodules`, so `vendor/forge` is an empty folder. Not specific to the Mac.
- **Workaround:** `git submodule update --init --depth 1 vendor/forge`. The script now says so itself.

## 2026-12-25 · Old Node although Homebrew's is new
- **Problem:** `node -v` shows 14, while `/opt/homebrew/bin/node -v` shows 26; the project needs 22+.
- **Cause:** a version manager's folder (`~/.servercontrol/shims`) comes before Homebrew's on `PATH`.
- **Workaround:** switch the version in the version manager, or put `/opt/homebrew/bin` first on `PATH`.
