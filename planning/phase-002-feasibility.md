# Phase 002 – Feasibility check (AI vs AI, headless)

## Scope
A Java program without GUI starts a game AI vs AI with two decks from text lists (`Match`, `GameRules`, `RegisteredPlayer`) and prints the result. Goal: prove that Forge runs as a library without the desktop UI.

## Decisions
- **Models:** `forge.view.SimulateMatch` (forge-gui-desktop) for the game flow, `HeadlessGui` from `forge-gui/tools/java/ForgeMatrixWriter.java` for initialisation. Both only read, not linked (forge-gui-desktop depends on Swing).
- **Initialisation:** `GuiBase.setInterface(new HeadlessGuiBase(...))` **before** `FModel.initialize(null, null)`, because `ForgeConstants` asks `GuiBase` for the assets path when it loads. Assets path = `vendor/forge/forge-gui` (contains `res/`), configurable via `FT_FORGE_ASSETS_DIR`.
- **Deck import:** a plain own parser `DeckText` (text only, testable without Forge); `ForgeDecks` then checks every name via `StaticData.instance().getCommonCards().getCard(name)` and builds a `forge.deck.Deck`. Unknown cards → clear error listing all missing names. Set hints like `(M21) 159` are ignored (Forge picks a printing).
- **Timeout:** the game runs on its own thread (`ExecutorService`), stopped after `FT_SIM_TIMEOUT_SECONDS` (default 300) as a draw, exit code 2.
- **Run:** `mvn -q compile exec:exec` – the exec plugin starts a separate JVM with `-Xmx2g` (Forge loads all card scripts into memory).
- **No Forge patch needed.**

## Work packages
- [x] `HeadlessGuiBase`, `ForgeBootstrap`
- [x] `DeckText` + `DeckTextTest` (JUnit 5)
- [x] `ForgeDecks` (text list → Forge deck)
- [x] `AiVsAiMain`
- [x] Sample decks `decks/red-aggro.txt`, `decks/green-stompy.txt` (60 cards each; all names present in `cardsfolder`)
- [x] CI step "AI vs AI simulation"
- [x] First successful run in CI

## Status log
- 2026-12-18: Code written. Forge signatures checked with `grep` against the submodule. Compiling in the cloud workspace impossible (Maven Central blocked). Parser checked with `javac`: both decks have 60 cards.
- 2026-12-18: CI run #50288723955: `Forge initialised in 7486 ms`, then `AI 2 (green-stompy) won on turn 26 (AllOpponentsLost) after 3284 ms`. Runs with `-Xmx2g`, no Forge patch, no trouble with `~/.forge`. **Phase 002 done.**

## Findings for phase 003
- `FModel.initialize` takes ~7.5 s → once when the gateway process starts, not per game.
- An AI game takes only seconds; the game blocks its thread until it ends → one thread per game.

## Open items
- None.
