# Learnings (Umgebungsprobleme)

Zu Beginn jeder Sitzung lesen. Format: Problem – Ursache – Umgehung.

## 2026-12-18 · Maven Central in der Claude-Cloud-Umgebung gesperrt
- **Problem:** `mvn … install` bricht sofort ab: `Unresolveable build extension: wagon-ftp:3.5.3` bzw. `repo.maven.apache.org: Name or service not known`.
- **Ursache:** Die Netzwerkrichtlinie der Cloud-Arbeitsumgebung erlaubt `repo.maven.apache.org` nicht (Proxy antwortet 403). npm-Registry und GitHub sind erreichbar.
- **Umgehung:** Nicht erneut versuchen. Java-Teile werden in GitHub Actions (CI) und lokal beim Projektinhaber gebaut. In der Cloud-Umgebung nur: reine Java-Klassen ohne Abhängigkeiten mit `javac` prüfen, Forge-Signaturen per `grep` gegen `vendor/forge` abgleichen, TypeScript normal bauen/testen.
- **Dauerhafte Lösung (Option):** `repo.maven.apache.org` in den claude.ai-Einstellungen (Capabilities → erlaubte Domains) freigeben; dann ist der volle Java-Build auch hier möglich.

## 2026-12-18 · Forge-Submodul flach klonen
- `git submodule add --depth 1 …` dauert ~15 s. Ein voller Klon mit Historie ist deutlich größer und unnötig.

## 2026-12-18 · JDK-Version
- Forge kompiliert mit `<release>17</release>` (Root-`pom.xml`). Gateway nutzt dasselbe. Ein neueres JDK (z. B. 21) funktioniert lokal ebenfalls.

## 2026-12-18 · Forge-POMs mit `${revision}` als Abhängigkeit unbrauchbar
- **Problem:** `mvn test` im Gateway: `Could not find artifact forge:forge:pom:${revision}`.
- **Ursache:** Forge nutzt Mavens „CI-friendly versions“ (`<version>${revision}</version>`) ohne `flatten-maven-plugin`. Die nach `~/.m2` installierten POMs behalten den Platzhalter wörtlich; innerhalb von Forges eigenem Build fällt das nicht auf, für fremde Projekte schon.
- **Umgehung:** `scripts/build-forge.sh` ersetzt `${revision}` nach dem `install` in den installierten POMs (nur in `~/.m2`, `vendor/forge` bleibt unverändert). Pfad zum lokalen Maven-Repo über `FT_MAVEN_LOCAL_REPO` änderbar.
