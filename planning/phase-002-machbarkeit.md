# Phase 002 – Machbarkeitstest (KI gegen KI, headless)

## Scope
Ein Java-Programm ohne GUI startet eine Partie KI gegen KI mit zwei Decks aus Textlisten (`Match`, `GameRules`, `RegisteredPlayer`) und gibt das Ergebnis aus. Ziel: beweisen, dass Forge als Bibliothek ohne Desktop-Oberfläche läuft.

## Entscheidungen
- **Vorbild:** `forge.view.SimulateMatch` (forge-gui-desktop) für den Spielablauf, `HeadlessGui` aus `forge-gui/tools/java/ForgeMatrixWriter.java` für die Initialisierung. Beide nur gelesen, nicht eingebunden (forge-gui-desktop hängt an Swing).
- **Initialisierung:** `GuiBase.setInterface(new HeadlessGuiBase(...))` **vor** `FModel.initialize(null, null)`, weil `ForgeConstants` beim Laden den Assets-Pfad von `GuiBase` abfragt. Assets-Pfad = `vendor/forge/forge-gui` (enthält `res/`), über `FT_FORGE_ASSETS_DIR` änderbar.
- **Deck-Import:** eigener schlichter Parser `DeckText` (reine Textverarbeitung, testbar ohne Forge), dann `ForgeDecks` prüft jeden Namen über `StaticData.instance().getCommonCards().getCard(name)` und baut einen `forge.deck.Deck`. Unbekannte Karten → klare Fehlermeldung mit allen fehlenden Namen. Set-Angaben wie `(M21) 159` werden ignoriert (Forge wählt eine Druckversion).
- **Timeout:** Spiel läuft in einem eigenen Thread (`ExecutorService`), Abbruch nach `FT_SIM_TIMEOUT_SECONDS` (Default 300) als Unentschieden, Exit-Code 2.
- **Start:** `mvn -q compile exec:exec` – das exec-Plugin startet eine eigene JVM mit `-Xmx2g` (Forge lädt alle Kartenskripte in den Speicher).
- **Kein Patch an Forge nötig.**

## Arbeitspakete
- [x] `HeadlessGuiBase`, `ForgeBootstrap`
- [x] `DeckText` + `DeckTextTest` (JUnit 5)
- [x] `ForgeDecks` (Textliste → Forge-Deck)
- [x] `AiVsAiMain`
- [x] Beispieldecks `decks/red-aggro.txt`, `decks/green-stompy.txt` (je 60 Karten; alle Namen in `cardsfolder` vorhanden)
- [x] CI-Schritt „AI vs AI simulation“
- [ ] Erster erfolgreicher Lauf (CI oder lokal): Ausgabe `RESULT: … won on turn …`, Laufzeit und Speicherbedarf hier notieren

## Statuslog
- 2026-12-18: Code geschrieben. Forge-Signaturen (`Match`, `GameRules.setAppliedVariants`, `RegisteredPlayer.setPlayer`, `GameLog.getLogEntries`, `Game.setGameOver`, `GameOutcome`, `CardPool.add`, `CardDb.getCard`, alle `IGuiBase`-Methoden) per `grep` gegen den Submodul-Stand abgeglichen. Kompilieren und Ausführen in der Cloud-Umgebung nicht möglich (Maven Central gesperrt). Parser mit `javac` geprüft: beide Decks ergeben 60 Karten.

## Offene Punkte
- Lauf verifizieren (CI oder lokal).
- Falls `FModel.initialize` im Headless-Modus an Einstellungen/Dateien im Benutzerverzeichnis (`~/.forge`) scheitert: Ursache in `learnings.md`, ggf. `adjustPrefs`-Funktion nutzen statt Forge zu patchen.
- Prüfen, ob `-Xmx2g` reicht; Startzeit von `FModel.initialize` notieren (relevant für Phase 003: einmal pro Gateway-Prozess, nicht pro Partie).
