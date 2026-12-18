# Phase 001 – Scaffold

## Scope
Monorepo structure, Forge as submodule, Maven build of the required Forge modules, JDK version taken from Forge, CI basis, an empty but working web app and protocol package.

## Decisions
- **Forge modules:** the gateway needs `forge-gui` (brings `forge-core`, `forge-game`, `forge-ai` transitively). Install: `mvn -q -pl forge-gui -am install -DskipTests -Dcheckstyle.skip` in `vendor/forge` (`-pl` = only this module, `-am` = "also make": every module it depends on, including the parent POM). Desktop, mobile and Android modules are not built.
- **Forge version:** release tags only, no `master` commits. Currently `forge-2.0.16` (submodule at `583714b8`, tag of 2026-11-11; switched from `master` `1e5864529e` / 2.0.17-SNAPSHOT on 2026-12-18). Kept as `forge.version` in `apps/gateway/pom.xml`; update it together with the submodule.
- **JDK:** Java 17 (`<release>17</release>` like Forge). CI uses Temurin 17.
- **The gateway is a standalone Maven project**, not a module of Forge's reactor – so `vendor/forge` stays unmodified.
- **No parent POM / multi-module structure** for us: one project, one `pom.xml`, easy to read.
- **npm workspaces** for `packages/protocol` and `apps/web`. TS sources are imported directly (`allowImportingTsExtensions`), no separate build step for the protocol package.
- **Protocol contract (starting point):** `PROTOCOL_VERSION` (TS) == `ProtocolVersion.VALUE` (Java), checked by `ProtocolContractTest`. Extended to every message type in phase 003.
- **Config:** environment variables `FT_*`, defaults only in `Config.java` and `.env.example`.

## Work packages
- [x] Git repo, submodule `vendor/forge` (shallow)
- [x] `CLAUDE.md`, `planning/plan.md`, `planning/learnings.md`
- [x] `scripts/build-forge.sh`
- [x] `apps/gateway/pom.xml` (Forge dependency, JUnit 5, exec plugin)
- [x] `packages/protocol` with version + Vitest
- [x] `apps/web`: Vite + React, theme CSS variables, i18n `de`/`en`, Vitest
- [x] Contract test for the protocol version
- [x] GitHub Actions CI (gateway + web)
- [x] README (Fan Content notice), CHANGELOG, LICENSE (GPL-3.0), `.env.example`
- [x] GitHub repo `enr-beck/forge-table` created, first push
- [x] First green CI run including the Forge build

## Status log
- 2026-12-18: Scaffold created. TS: typecheck, 4 Vitest tests and Vite build green. Java: Maven build impossible in the cloud workspace (Maven Central blocked, see learnings.md); `DeckText`/`Config`/`ProtocolVersion` compiled with `javac`, parser checked by hand.
- 2026-12-18: First CI run (#50288233844): web job green, Forge build green, gateway tests red because of `${revision}` in the installed Forge POMs (see learnings.md). Fixed in `build-forge.sh`; CI actions bumped to v5 (Node 20 deprecation).
- 2026-12-18: CI run #50288723955 fully green. Forge build in CI ~34 s (with Maven cache), gateway tests ~6 s. **Phase 001 done.**
- 2026-12-18: Project language switched to English (code, docs, planning); only `de.json` stays German.

## Open items
- None. When updating the submodule, update `forge.version` in `apps/gateway/pom.xml` too.
