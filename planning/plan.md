# forge-table – Plan

## Vision
Ein Browser-Client für die Forge-Engine, mit dem eine Freundesrunde online gegeneinander spielen kann – ohne Forge-Desktop zu installieren. Forge bleibt die einzige Quelle für Regeln; wir bauen nur eine dünne Übersetzungsschicht und eine Web-Oberfläche.

## Architektur

```
Browser (apps/web, React)  ──WebSocket/JSON──▶  Gateway (apps/gateway, Java)  ──Java-Aufrufe──▶  Forge (vendor/forge)
        ▲                                              │
        └──────── packages/protocol (TS-Typen) ◀───────┘  forgetable.gateway.protocol (Java), Vertragstest
```

- **Forge** spricht mit jeder Oberfläche nur über `forge.gui.interfaces.IGuiGame`; menschliche Spieler steuert `PlayerControllerHuman`.
- **Gateway:** pro menschlichem Spieler eine eigene `IGuiGame`-Implementierung nach dem Vorbild von `forge.gamemodes.net.server.RemoteClientGuiGame`. Sie übersetzt Aufrufe in JSON und wartet (mit Timeout) auf Antworten aus dem Browser – analog zu Forges `ReplyPool`. Anzeige-Zustand kommt aus `GameView`/`CardView`/`PlayerView`/`StackItemView`, gefiltert pro Spieler.
- Forges eigener Netzwerkmodus (Netty + Java-Serialisierung) wird **nicht** genutzt, nur als Vorlage für die Liste der Aufrufe (`ProtocolMethod`).
- **Kartenbilder:** Scryfall-API, mit Cache und unter Beachtung der Nutzungsrichtlinien (Rate-Limit, User-Agent).
- **Headless-Start von Forge:** eigene schlanke `IGuiBase` (Vorbild: `forge-gui/tools/java/ForgeMatrixWriter.java`), Assets-Verzeichnis = `vendor/forge/forge-gui/`.

## Phasen-Index

| Nr. | Datei | Ziel | Status |
|---|---|---|---|
| 001 | [phase-001-geruest.md](phase-001-geruest.md) | Monorepo, Submodul, Maven-Build der Forge-Module, JDK aus Forge, CI | Code fertig, Java-Build in CI zu verifizieren |
| 002 | [phase-002-machbarkeit.md](phase-002-machbarkeit.md) | Headless KI gegen KI mit Decks aus Textlisten | Code fertig, Lauf in CI/lokal zu verifizieren |
| 003 | – | Gateway: `IGuiGame` über WebSocket; ein Mensch gegen KI, nur über JSON (Testkonsole) | offen |
| 004 | – | Minimaler React-Client: Hand, Spielfeld, Stack, Leben, Hinweistext mit OK/Abbrechen, Auswahldialoge | offen |
| 005 | – | Mensch gegen Mensch: Lobby mit Raumcode, Deck-Import als Textliste, Wiederverbinden, Playwright-Smoke-Test | offen |
| 006+ | – | Feinschliff: Ziel-Pfeile, Kampfzuweisung, Mana-Bezahlung, Timer, Commander mit mehr Spielern | offen |

Phasen-Dateien ab 003 werden zu Beginn der jeweiligen Phase angelegt.
