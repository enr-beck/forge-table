# Learnings (environment problems)

Read at the start of every session. Format: problem – cause – workaround.

## 2026-12-18 · Maven Central blocked in the Claude cloud workspace
- **Problem:** `mvn … install` fails immediately: `Unresolveable build extension: wagon-ftp:3.5.3` / `repo.maven.apache.org: Name or service not known`.
- **Cause:** the cloud workspace's network policy does not allow `repo.maven.apache.org` (proxy answers 403). The npm registry and GitHub are reachable.
- **Workaround:** don't retry. Java is built in GitHub Actions (CI) and locally by the owner. In the cloud workspace only: compile dependency-free Java classes with plain `javac`, check Forge signatures with `grep` against `vendor/forge`, build and test TypeScript normally. For phase 003 the owner agreed to free pushes to the `phase-003` branch for CI runs.
- **Permanent fix (option):** allow `repo.maven.apache.org` in claude.ai settings (Capabilities → allowed domains).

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
