# CLAUDE.md – forge-table

Browser-Client für die Forge-Engine, damit Freunde online gegeneinander spielen können. Nur Freundesrunden, kein öffentlicher Dienst.
Der Projektinhaber kann TypeScript/React gut, Java kaum (zuletzt im Studium). Danach richtet sich, wie Java-Code aussieht und erklärt wird.

**Zu Beginn jeder Sitzung:** `planning/learnings.md` lesen, dann die aktuelle Phasen-Datei in `planning/` (siehe Index in `planning/plan.md`).

## Aufbau

| Pfad | Inhalt |
|---|---|
| `apps/gateway` | Java 17, Maven. Bindet forge-game/forge-ai/forge-gui als Bibliotheken ein, übersetzt `IGuiGame` ↔ JSON (ab Phase 003: Javalin + WebSocket + Jackson). |
| `apps/web` | React + Vite + TypeScript. |
| `packages/protocol` | TypeScript-Typen aller Nachrichten. Java-Gegenstück: Paket `forgetable.gateway.protocol`. |
| `vendor/forge` | Forge als Git-Submodul, **unverändert**. |
| `planning/` | Plan, Phasen-Dateien, Learnings (Deutsch). |
| `decks/` | Beispieldecks als Textlisten. |

## 1. Strikte Grenzen
- Nur Forge kennt Spielregeln.
- Das Gateway **übersetzt nur**: keine Regel-Logik, keine Kartenlogik, keine eigene Prüfung von Spielzügen.
- `apps/web` **zeigt nur an**: keine Regeln, keine Kartenlogik, keine Ableitung von „was ist legal“. Legal ist, was Forge anbietet.
- Das Protokoll liegt **nur** in `packages/protocol` (TS) bzw. `forgetable.gateway.protocol` (Java). Ein Vertragstest prüft, dass beide übereinstimmen. Neue Nachricht = beide Seiten + Test.
- Patches an `vendor/forge` nur, wenn es nicht anders geht – dann mit Begründung in der Phasen-Datei.

## 2. Versteckte Informationen
- Jeder Client bekommt nur seine gefilterte Sicht: keine fremden Handkarten, keine Bibliotheksreihenfolge, keine Morph-/verdeckten Karten anderer.
- Gefiltert wird im Gateway anhand von Forges Sichtbarkeit (`IMayViewCards`, `CardView.canBeShownTo…`), nicht mit eigenen Regeln.
- Dafür gibt es einen eigenen Test (`HiddenInfoTest`), der bei jeder Protokolländerung mitläuft.

## 3. Sicherheit (schlank, Freundesrunde)
- Räume mit Einladungscode, Origin-Prüfung, Limits für Nachrichtengröße und -rate, Heartbeat.
- Wiederverbinden mit Sitzungstoken; Token nur gehasht speichern.
- Betriebsgrenzen sind **Konfiguration über Umgebungsvariablen** (Präfix `FT_`), keine Konstanten im Code. Defaults stehen an genau einer Stelle (`Config`-Klasse) und in `.env.example`.

## 4. Code
- TypeScript `strict`; kein `any` ohne Kommentar mit Begründung.
- Farben nur über CSS-Variablen in `apps/web/src/theme.css` (`:root`).
- Sichtbare UI-Texte nur über Sprachdateien `apps/web/src/i18n/de.json` und `en.json`. Kartentexte kommen aus Forge.

## 5. Java für Einsteiger
- Java-Code klein und schlicht: keine Spring-Magie, keine Dependency-Injection-Frameworks, wenig Abstraktion, lieber eine Klasse mehr als eine clevere Hierarchie.
- Neue Java- oder Maven-Konzepte beim ersten Auftreten in 1–2 Sätzen erklären (im Chat, bei Bedarf als Kommentar).
- Befehle zum Bauen und Starten **immer vollständig** zeigen (mit `cd`, Umgebungsvariablen und allen Flags).

## 6. Token sparen
- In `vendor/forge` nie breit erkunden oder Verzeichnisse rekursiv listen. Erst `grep -rn … --include=*.java <modul>/src/main/java`, dann nur den Ausschnitt lesen (`sed -n a,bp`).
- Nie lesen/durchsuchen: `vendor/forge/forge-gui/res/` (Kartenskripte, Editionen, Bilder), `node_modules/`, `target/`, `dist/`, `package-lock.json`, Logs.
- Befehlsausgaben (Maven, Tests, Build) immer mit `2>&1 | tail -40`; Maven mit `-q`.
- Während der Arbeit nur gezielte Checks (eine Testklasse: `mvn -q test -Dtest=Klasse`, eine Testdatei: `npx vitest run pfad`, Typecheck nur des betroffenen Workspaces). Voller Lauf am Ende der Phase.
- Keine Subagents für einfache Suchen.
- Wiederkehrende Abläufe: einen Skill unter `.claude/skills/` **vorschlagen** (mit erwarteter Ersparnis), nicht ungefragt anlegen.
- Übergabe zwischen Sitzungen über die Phasen-Datei (Statuslog, offene Punkte), nicht über den alten Chat.

## 7. Phasen
- `planning/plan.md`: Vision, Architektur, Phasen-Index.
- Pro Phase `planning/phase-NNN-<kurzname>.md` (dreistellig) mit Scope, Entscheidungen, Arbeitspaketen, Statuslog.
- Umgebungsprobleme mit Ursache und Umgehung in `planning/learnings.md`.

## 8. Tests
- Gateway: JUnit 5. Web/Protocol: Vitest. Ein einziger Playwright-Smoke-Test (zwei Browser-Clients spielen bis zum ersten Zug), ab Phase 005.
- Neue Protokollnachricht = neuer Test.

## 9. Versionen und Dokumente
- SemVer ab 0.1.0, `CHANGELOG.md` (Keep a Changelog).
- README, CHANGELOG, Commit-Messages, Code-Kommentare: Englisch. Planung: Deutsch.
- Git-Tags nur auf ausdrückliche Anweisung. Vor einem Push fragen.

## 10. Lizenz und Name
- GPL-3.0 (bindet Forge ein).
- Kein „Magic: The Gathering“-Branding, keine Logos von Wizards of the Coast in Name, Texten und Assets. Hinweis auf die Fan Content Policy steht in der README.

## Befehle (Kurzreferenz)

```bash
# Einmalig bzw. nach Submodul-Update: Forge-Module ins lokale Maven-Repo (~/.m2) installieren
cd <repo> && ./scripts/build-forge.sh 2>&1 | tail -40

# Gateway: Tests
cd <repo>/apps/gateway && mvn -q test 2>&1 | tail -40

# Phase 002: KI gegen KI
cd <repo>/apps/gateway && mvn -q compile exec:exec -Dsim.deck1=../../decks/red-aggro.txt -Dsim.deck2=../../decks/green-stompy.txt 2>&1 | tail -40

# Web + Protocol
cd <repo> && npm install && npm run typecheck && npm test 2>&1 | tail -40
```
