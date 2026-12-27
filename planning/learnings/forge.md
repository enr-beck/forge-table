# Learnings: Forge: build, version, threads

Index: [learnings.md](../learnings.md). Format: problem – cause – workaround.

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

## 2026-12-18 · Pinning Forge to a release tag
- **New release?** `./scripts/check-forge-release.sh`; the workflow `forge-release.yml` runs it every day and opens one issue per new tag. GitHub switches scheduled workflows off after 60 days without repository activity (Actions tab → enable again).
- **Update the submodule:** `cd vendor/forge && git fetch --depth 1 origin tag forge-X.Y.Z && git checkout forge-X.Y.Z`, then set `forge.version` in `apps/gateway/pom.xml` to `X.Y.Z` and run `./scripts/build-forge.sh`. List tags without a full fetch: `git ls-remote --tags --refs https://github.com/Card-Forge/forge.git | sort -t/ -k3 -V | tail -3`. Do not run `git fetch --tags` in the shallow submodule: it pulls history and hangs for minutes.
- **Version:** a release tag has the literal version (`2.0.16`) in all POMs, not `${revision}`; `build-forge.sh` handles both.
- **Behaviour difference 2.0.16 vs. master (Dec 2026):** `ProtocolGuiGame.setGameView` sends the view immediately, and `HostedMatch` calls it before `setOriginalGameController`. So the GUI has no current player yet; the gateway skips that push (`JsonGuiRemote`: no `state` while `projector.you()` is null).
- **Golden logs (phase 031):** a new Forge version usually changes how the AI plays, so `AiVsAiGoldenTest` fails. Write the logs again (`mvn -q test -Dtest=AiVsAiGoldenTest -Dsim.golden.update=true`), skim `git diff src/test/resources/sim-golden` for anything that looks wrong, commit.
- **Preconstructed decks (phase 084):** run `scripts/import-precons.mjs` again (commands in its head): decks the new Forge ships drop out of our list, new ones get their kind. `PreconDecksTest` checks both.
- **Workarounds that watch for a Forge fix** (rule in `CLAUDE.md` section 1, every workaround for a Forge bug has one): tests named `forgeStill…` assert Forge's own faulty behaviour and fail once a new Forge version fixes it; their message says which workaround to remove (e.g. `KeywordsTest.forgeStillDoublesTheFromInItsOwnTitle` → `ViewProjector.doubledFrom`).
- **After 2.0.16:** `ForgeBugsTest` notices two more fixes. (1) Forge cannot set up the board of four puzzles (`Puzzles.BROKEN_IN_FORGE`: an Aura or precast spell makes `GameState.applyToGame` crash); one that works again can go back into the list. (2) With two copies of the card *Flashback* in its graveyard Forge's AI asks itself without end whether it would play them (`ComputerUtil.targetPlayableSpellCard`: each is a target for the other; `StackOverflowError`, only during combat with an empty stack); then remove `NOT_FOR_THE_AI` in `FuzzGame` (phase 042).
- **Always `mvn -q clean test` after changing `forge.version`.** Without `clean`, Maven reused classes compiled against the old Forge, so local tests passed while CI failed to compile (`ProtocolMethod.confirmWithCards`/`showPlanarDiceResult` exist only after 2.0.16).
- **Check `ProtocolMethod` signatures, not only names:** the gateway reads arguments from `Object[]`, so a changed parameter list compiles but breaks at run time. Compare with `diff <(git -C vendor/forge show OLD:forge-gui/src/main/java/forge/gamemodes/net/ProtocolMethod.java | grep -E "^\s+[a-zA-Z]+\s*\(Mode") <(grep -E "^\s+[a-zA-Z]+\s*\(Mode" vendor/forge/forge-gui/src/main/java/forge/gamemodes/net/ProtocolMethod.java)`.

## 2026-12-22 · The search shortcut kw: finds nothing
**Problem:** `kw:flying` in Forge's card search (`AdvancedSearchParser`) never matches a card (2.0.16).
**Cause:** the parser turns the typed value into lower case, `CardRules.hasStartOfKeyword` compares it case-sensitively with the keywords of the card scripts ("Flying").
**Workaround:** `CardQuery.keyword` in the gateway compares without case. `DeckEditorTest.forgeStillFindsNoKeywordInTheSearch` fails once Forge fixes it.

## 2026-12-22 · Auto does nothing for emerge and offering
**Symptom:** while paying for Elder Deep-Fiend with emerge, *Auto* is enabled but a click does nothing.
**Cause:** Forge enables Auto by trying the payment (`ComputerUtilMana.getManaSourcesToPayCost`); at its end `CostPayment.handleOfferings` with `test = true` forgets the creature chosen for the sacrifice, and the real payment then stops with "nothing was chosen". Same code in 2.0.16 and on `master` (2026-12-22).
**Workaround:** `PaymentInfo.payWithAuto` hides the sacrifice from Forge while Auto pays. `ScenarioCommonTest.forgeStillCannotAutoPayAfterASacrifice` fails once Forge pays by itself and says what to remove; `autoPaysACostLoweredByASacrifice` must stay green.

## 2026-12-20 · `PlayerView.getHasPriority` lags behind
**Symptom:** after phase 047 (the prompt box hides its buttons while `hasPriority` is false) every documentation scene stalled: both players saw *Waiting …*, although Forge asked Alex for priority (prompt *Priority: Alex*, OK and *End Turn* on).
**Cause:** Forge sets the flag only at the end of a round of priority (`PhaseHandler`, `p.setHasPriority(getPriorityPlayer() == p)` after a pass). `setPriority`/`resetPriority` at the start of a step do not touch it, so before anybody passed in a game nobody had priority, and later the flag can name the previous holder for a moment.
**Workaround:** `ViewProjector.hasPriority` uses `game.getPhaseHandler().getPriorityPlayer()` (and nobody while the stack resolves). Test: `ScenarioPriorityTest`.

## 2026-12-22 · An endless effect cannot be stopped from outside
**Symptom:** with 27 Doubling Seasons, creating a token keeps the game thread in `TokenEffectBase.makeTokenTable` until the memory is full. Closing the room or `Game.setGameOver` from another thread does not end the loop.
**Cause:** Forge has no limit there and does not look at the thread's interrupt flag. Its AI meets the same loop earlier: it tries the spell out in a copy of the game (Flat Monte Carlo), on the game thread; the time limit is only checked between steps.
**Workaround:** each token fires `GameEventCardChangeZone`; a listener that throws an `Error` leaves the effect (Guava's `EventBus` swallows exceptions but not errors). `BoardGuard.play` runs `PhaseHandler.mainGameLoop` inside the start-game hook to catch it; `GuardedAi` does the same for copies (created through `LobbyPlayerAi.createIngamePlayer`). Before `setGameOver(Draw)` every player needs `intentionalDraw()`, otherwise all of them have "won". After a Forge update check that the hook is still the last step of `setupFirstTurn` and that `FlatMonteCarloPicker.rollout` still catches `OutOfMemoryError`. Test: `BoardLimitTest`.

## 2026-12-23 · A yield marker ends without a prompt in a skipped phase (phase 076)
- **Problem:** "pass until" (`YieldUpdate.SetMarker`) reaches its phase, but Forge asks nothing and the game runs on.
- **Cause:** by design: the marker only stops Forge from passing; a phase set to be skipped (`SkipPhase`) is passed anyway. Forge's own client removes the skip when the marker is set (`AbstractGuiGame.handleYieldMarkerToggle`).
- **Workaround:** `PassUntil` sets a stop there for as long as it is needed. It changes `YieldController` directly, because `sendYieldUpdate` may pass priority at once.

## 2026-12-23 · Forge's German card names: no switch per player, no *Forest* (phase 081)
- **Problem:** German names are wanted per player, but `CardTranslation.preloadTranslation` switches the language of the whole program, rules texts included. In `cardnames-de-DE.txt` the basic land *Forest* is still called "Forest", and about 800 other faces have no German name (many front faces, e.g. *Delver of Secrets*).
- **Cause:** Forge is made for one player per program; the names are gaps in Forge's file.
- **Workaround:** `GermanNames` reads the file itself and adds "Wald". `GermanNamesTest.forgeStillHasNoGermanNameForForest` fails once Forge has it: then remove `GermanNames.withForest`.

## 2026-12-23 · Card ids identify a card, and `CardView.getHiddenId` does not replace them (phase 087)
- **Problem:** `CardView.getId` stays the same in every zone and follows the deck list, so it tells which card lies face down.
- **Cause:** `getHiddenId` is made for Forge's own texts ("Face-down card (H57)"). Without a hidden number it answers with the real id; a card cast face down (`turnFaceDownNoUpdate`) gets no new one; it is the same for all viewers. `ControlGainEffect` writes the real id of a face-down creature into the log.
- **Workaround:** `CardIds` gives each viewer own numbers and removes such ids from texts; send card ids only through `ViewProjector.cardId`. Not tied to a bug in Forge (it needs one number per viewer), so no `forgeStill…` test.

## 2026-12-25 · The log names a hand card when a cast is broken off
- **Problem:** every player and spectator read e.g. "Shock (63) - [AI did not cast, no legal targets]" while Shock was still in the AI's hand.
- **Cause:** Forge fires `GameEventAddLog(STACK_ADD, text)` without the card, so there is nothing to check with `mayView`: `ComputerUtil.handlePlayingSpellAbility`, `MagicStack.abortIllegalAddition` and `returnStrandedSpell`, `PlayerControllerAi.playWithRollback` ("card #63"). What does get onto the stack comes with its card.
- **Workaround:** `GameLogFeed.isBrokenOffCast` leaves out `STACK_ADD` lines without a card, for everybody. After a Forge update, check new `GameEventAddLog` calls without a card. Test: `ForgeBugsTest.forgeStillNamesTheHandCardOfABrokenOffCast`.
