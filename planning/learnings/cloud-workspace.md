# Learnings: Claude cloud workspace

Index: [learnings.md](../learnings.md). Format: problem – cause – workaround.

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

## 2026-12-19 · Playwright browser version in the Claude cloud workspace
- **Problem:** `npx playwright test` fails with `Executable doesn't exist at /opt/pw-browsers/chromium_headless_shell-1260/…`.
- **Cause:** the repo pins a newer Playwright than the Chromium pre-installed in the cloud workspace (build 1243).
- **Workaround:** a temporary config next to `playwright.config.ts` that sets `use.launchOptions.executablePath: "/opt/pw-browsers/chromium"` (`import base from "./playwright.config.ts"; export default { ...base, use: { ...base.use, launchOptions: { executablePath: "/opt/pw-browsers/chromium" } } };`), run with `-c`, delete afterwards. Do not run `playwright install`.
- **Scenes of `browser-check`** (2026-12-20): export `FT_CHROMIUM=/opt/pw-browsers/chromium` before `browser-check.sh`; `e2e/scene.config.ts` then launches that browser. No temporary config needed.

## 2026-12-20 · Whole gateway suite takes ~10 minutes in the cloud workspace
- **Problem:** `check.sh full` took 11.5 min from a cold start (Java tests alone 587 s), too slow for the Stop hook that runs `scripts/check.sh` at every turn end.
- **Cause:** the workspace has 4 cores, so the game tests run in one JVM (`forks()` needs 12 cores for 4 JVMs); the owner's machine needs ~90 s.
- **Workaround:** `scripts/check.sh` runs `check.sh quick` (all fast steps plus `ProtocolContractTest` and `HiddenInfoTest`, ~1 min warm). The whole suite runs in CI; `scripts/check.sh --full` at the end of a phase, in the background with a 600000 ms timeout.

## 2026-12-29 · README screenshots with card images
- **Problem:** `doc-images.sh` shows text cards instead of card images in the cloud.
- **Cause:** the network blocks Scryfall. Both hosts are needed: `api.scryfall.com` and `cards.scryfall.io` (the image files). With all scenes at once Scryfall may answer some requests with 429; those cards stay text cards.
- **Workaround:** the owner allowed both hosts in the cloud environment; set `FT_CHROMIUM=/opt/pw-browsers/chromium`. Check `gateway.log` for 429 and do not copy a picture with text cards in it.
