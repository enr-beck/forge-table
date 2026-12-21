# Phase 056 – Table details

## Scope
Four small things at the table that Forge already knows but the client does not show well: the card's current text, colour and land type choices as plain text buttons, dice rolls and Chaos Orb flips that only appear in the log, and a coin flip banner that can stay up.

- **Coin flip banner:** fix the coin staying up when `coinFlip` becomes `null` within `COIN_FLIP_MS` (e.g. a flip that ends the game; the reducer clears it on `gameOver` and on a reset).
- **Current card text:** the card overlay shows Forge's current text (`CardView.getText()`, abilities gained or lost during the game); a small switch shows the printed text (`CardState.text`) when the two differ.
- **Colour and basic land type choices:** `ChooseDialog` shows mana symbols (`ManaShape`) for colours and the matching mana symbol plus the name for basic land types (Plains = W, Island = U, …).
- **Dice rolls and flip onto the battlefield:** show Forge's `GameEventRollDie` (sides, result) and `GameEventFlipOntoBattlefield` (*Chaos Orb*) at the table like the coin flip.

Out of scope: who rolled the die (Forge's event does not say, and guessing from the stack could be wrong); land card images in the choice dialog; any change to which options Forge offers.

## Decisions
- **Coin flip timer:** as for the *You have priority* notice: a second effect keyed on the shown flip owns the timer, so clearing `coinFlip` no longer cancels it.
- **Card text:** current text by default, printed text on a toggle that only shows when they differ (owner, 2026-12-21). The current text is sent only for cards the viewer may see, with the same filter as the other card fields.
- **What "current text" is:** Forge's rules text + ability text of the shown face (`CardStateView.getRulesText` + `getAbilityText`), not all of `CardView.getText()`: its later parts (`Remembered`, *Cloned by*, *Paired With*, …) name cards by `CardView.toString`, which masks face-down cards but not cards in hidden zones. For an unchanged card Forge's text equals the Oracle text character for character (checked: Serra Angel, Levitation), so the client compares them after evening out line endings; a card that lost all abilities has `currentText` null.
- **Choice kind:** set by the gateway from Forge's types, not by reading the labels (owner, 2026-12-21). Built as a field `mana` per option (`ChoiceOption`, "W" … "C") instead of one `optionKind` per request: with only the kind, the client would still have to read the labels to know which option is which colour. Colours come as `MagicColor.Color` (symbol `getShortName`, label now Forge's `getTranslatedName`, before the enum name "WHITE"); basic land types as Forge's untranslated type strings, mapped with `MagicColor.Color.getBasicLandType`. Card-name lists stay without symbols (Forge sends `CardFaceView`, checked for "Island"). Display only: every option and its order stay Forge's.
- **Land types:** mana symbol + name via `ManaShape`, no new images (owner, 2026-12-21).
- **Dice:** shown like the coin, without the roller; the log already names the source (owner, 2026-12-21). Own messages `diceRoll` (all dice of one batch of game events, so several dice show together; planar dice left out, no Planechase) and `flipOntoBattlefield` (only Forge's finished event, with the hit cards' names: Forge destroys them right after, so ids alone would point at nothing; null for a face-down card), not one shared with the coin: the contents differ too much.
- **Shown once:** coin, dice and card flip share `useShownOnce` (the coin's fixed timer pattern) and a centred container where they stack.
- **Protocol:** version 52 (once for the phase): `currentText` per card, `mana` per choice option, new messages (or a common message with the coin) for die rolls and flips onto the battlefield. Both sides + fixtures + contract test, `HiddenInfoTest` for the card text.

## Work packages
- [x] Web: coin flip timer fix + Vitest test
- [x] Gateway: current card text in the card mapping, only for visible cards + JUnit test, `HiddenInfoTest`
- [x] Gateway: `mana` per option for colour and basic land type choices + JUnit test
- [x] Gateway: die rolls and flips onto the battlefield from `handleGameEvents` (as `sendCoinFlips`) + JUnit test
- [x] Protocol: `packages/protocol` and `forgetable.gateway.protocol`, version 52, fixtures, contract test
- [x] Web: overlay toggle current/printed text; `ChooseDialog` with symbols; die and Chaos Orb display; texts in `i18n/de.json` and `en.json`, colours via `theme.css`
- [x] Playwright smoke test still green
- [x] Version, `CHANGELOG.md`, `docs/playing.md`
- [x] README screenshots checked, renewed if outdated (`CLAUDE.md` section 9)

## Status log
- 2026-12-21: Phase created from four backlog items of section A; decisions on card text, choice kind, land types and dice settled with the owner.
- 2026-12-21: Coin flip banner fixed: a second effect keyed on the shown flip owns the timer (`GameTable.tsx`), test in `GameTable.test.tsx` (fails without the fix); no CHANGELOG entry, the coin flips themselves are still unreleased. GameTable tests 47/47.
- 2026-12-21: Current card text: protocol 52 `currentText` per card (`ViewProjector.currentText`), `ScenarioCurrentTextTest` (Levitation gains, Turn to Frog loses, unchanged cards equal), `HiddenInfoTest` checks the field on hidden cards and the opponent's face-down morph (null, no "Morph"/name); overlay switch *Now*/*Printed* (`game/cardText.ts`, `CardImages.tsx`), Vitest 29/29 in the touched files.
- 2026-12-21: Colour and basic land type choices: protocol 52 `mana` per `ChoiceOption` (`ViewProjector.option`), `ScenarioChoicesTest` (Painter's Servant W U B R G, Realmwright land types, card names without symbols, 9/9), chip in `OptionPreview`, dialog tests 38/38.
- 2026-12-21: Dice and Chaos Orb: `diceRoll` and `flipOntoBattlefield` (`JsonGuiRemote.sendPublicEvents`, also to spectators), `ScenarioChanceTest` (Growth Spurt: the rolled die is the +X/+X; Chaos Orb: one finished flip, hits only near the aimed card and destroyed; both for any result), `DiceRoll`/`CardFlip` with `useShownOnce`, reducer, GameTable and CardFlip tests.
- 2026-12-21: `scripts/dev.sh --scenario NAME` starts gateway and client with a test scenario as `FT_START_STATE` (without a name it lists them with their first comment line), `docs/development.md`; a list in the browser went to the backlog (owner).

- 2026-12-21: Phase done. `scripts/check.sh --full` green (287 gateway tests in 72 classes), CI green (gateway, web, e2e). Browser checks: overlay switch (Grizzly Bears with Levitation), colour dialog (Painter's Servant), dice (Growth Spurt) and Chaos Orb. Screenshots current: the new displays appear only on these events, none of the README images shows one.

## Open items
- A colour choice between exactly two colours comes from Forge as a yes/no question with the colour names as button labels (`PlayerControllerHuman.chooseColorCommon` → `InputConfirm`), not as `choose`: no symbols there yet.
- Forge's extras from `getText()` (*Cloned by*, *Paired With*, chosen direction, *can block an additional creature*) are not shown; only with a filter for the `Remembered` list, if ever wanted.
