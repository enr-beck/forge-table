# Phase 001 – Gerüst

## Scope
Monorepo-Struktur, Forge als Submodul, Maven-Build der benötigten Forge-Module, JDK-Version aus Forge, CI-Grundlage, leere aber lauffähige Web-App und Protokoll-Paket.

## Entscheidungen
- **Forge-Module:** Das Gateway braucht `forge-gui` (bringt `forge-core`, `forge-game`, `forge-ai` transitiv mit). Installation: `mvn -q -pl forge-gui -am install -DskipTests -Dcheckstyle.skip` in `vendor/forge` (`-pl` = nur dieses Modul, `-am` = „also make“: alle Module, von denen es abhängt, inkl. Parent-POM). Desktop-, Mobile- und Android-Module werden nicht gebaut.
- **Forge-Version:** `2.0.17-SNAPSHOT` (Submodul-Stand `1e5864529e`, 2026-12-18). Steht als `forge.version` in `apps/gateway/pom.xml`; nach Submodul-Update dort anpassen.
- **JDK:** Java 17 (`<release>17</release>` wie Forge). CI nutzt Temurin 17.
- **Gateway ist ein eigenständiges Maven-Projekt**, kein Modul von Forges Reactor – so bleibt `vendor/forge` unverändert.
- **Kein Parent-POM / keine Maven-Multimodul-Struktur** für uns: ein Projekt, eine `pom.xml`, einfach zu lesen.
- **npm-Workspaces** für `packages/protocol` und `apps/web`. TS-Quellen werden direkt importiert (`allowImportingTsExtensions`), kein separater Build-Schritt für das Protokoll-Paket.
- **Protokoll-Vertrag (Startpunkt):** `PROTOCOL_VERSION` (TS) == `ProtocolVersion.VALUE` (Java), geprüft durch `ProtocolContractTest`. Ab Phase 003 wird der Test auf alle Nachrichtentypen erweitert.
- **Config:** Umgebungsvariablen `FT_*`, Defaults nur in `Config.java` und `.env.example`.

## Arbeitspakete
- [x] Git-Repo, Submodul `vendor/forge` (flach)
- [x] `CLAUDE.md`, `planning/plan.md`, `planning/learnings.md`
- [x] `scripts/build-forge.sh`
- [x] `apps/gateway/pom.xml` (Forge-Abhängigkeit, JUnit 5, exec-Plugin)
- [x] `packages/protocol` mit Version + Vitest
- [x] `apps/web`: Vite + React, Theme-CSS-Variablen, i18n `de`/`en`, Vitest
- [x] Vertragstest Protokollversion
- [x] GitHub-Actions-CI (Gateway + Web)
- [x] README (EN, Fan-Content-Hinweis), CHANGELOG, LICENSE (GPL-3.0), `.env.example`
- [x] GitHub-Repo `enr-beck/forge-table` angelegt, erster Push
- [ ] Erster grüner CI-Lauf inkl. Forge-Build

## Statuslog
- 2026-12-18: Gerüst angelegt. TS: Typecheck, 4 Vitest-Tests und Vite-Build grün. Java: Maven-Build in der Cloud-Umgebung nicht möglich (Maven Central gesperrt, siehe learnings.md); `DeckText`/`Config`/`ProtocolVersion` mit `javac` kompiliert und Parser manuell geprüft. Forge-abhängiger Code gegen Forge-Quellen per `grep` abgeglichen, aber noch nicht kompiliert.

- 2026-12-18: Erster CI-Lauf (#50288233844): Web-Job grün, Forge-Build in CI grün, Gateway-Tests rot wegen `${revision}` in den installierten Forge-POMs (siehe learnings.md). Fix in `build-forge.sh`; CI-Actions auf v5 gehoben (Node-20-Deprecation).

## Offene Punkte
- Erster CI-Lauf muss zeigen, dass `build-forge.sh` und `mvn test` durchlaufen (Dauer des Forge-Builds notieren).
- Prüfen, ob `actions/setup-java` mit `cache: maven` den Forge-Build spürbar beschleunigt; sonst Cache-Key auf den Submodul-Commit legen.
