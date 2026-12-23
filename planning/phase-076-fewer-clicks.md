# Phase 076 – Fewer clicks at the table

## Scope
Three things Forge can do that saved nobody a click yet, most useful in Commander games with four players.

- **Always yes / always no** for "you may" triggers, remembered for the running game.
- **Pass until a phase** of a certain player, e.g. an opponent's end step.
- **A whole pile attacks** with one click.

Out of scope: macros (backlog); dragging a whole pile onto an opponent (click the opponent, then the button).

## Decisions
- **Owner, 2026-12-23** (drafts: project files `fewer-clicks/`): two small buttons below *Yes* / *No*, no checkbox; the
  answer holds for all cards with the same ability, not for one copy; a button *Pass until …* with a grid (a row per
  player), no right click on the phase bar; a button on the pile, a click on a card still means that card alone.
- **"Same ability" is Forge's:** the key without the card in front (`AutoYieldStore.abilitySuffix`), as in Forge's own
  mode "per ability". Two different cards with the very same trigger text share the answer.
- **Remembered answers sit in the list of the auto-yields** (`AutoYields`, `state.autoYields` with `answer`): one place to
  take things back, one action `stopAutoYield`.
- **`sendYieldUpdate(TriggerDecision)`, not `setTriggerDecision`:** like auto-yield (phase 018), the latter writes to a
  place Forge does not read for remote players. So the gateway presses Yes or No for the open question itself.
- **Only Forge's own question counts** (`JsonGuiRemote.askingTrigger`: its text and the trigger on top of the stack).
  Questions while an ability resolves are not remembered; Forge has nothing for them.
- **A stop on loan** (`PassUntil`): Forge does not ask in a skipped phase, not even where its marker ends. The gateway sets a
  stop there and removes it once the game has left the phase, if the player has none of their own.
- **A player who is out:** Forge would wait for their turn for the rest of the game, so the gateway ends the marker.
- **A button of our own to stop:** Forge switches its *Cancel* button off at the first cleanup step
  (`PlayerControllerHuman.autoPassCancel`), and passing until a phase often runs over several turns.
- **Interrupts** are Forge's defaults, as for *Pass until end of turn*: an opponent's spell or activated ability, an attack
  on you.
- **Protocol:** version 69 (68 belongs to phase 075, which runs at the same time): `prompt.canRemember`,
  `state.passUntil`, `autoYields[].answer`, actions `alwaysAnswer`, `passUntil`,
  `stopPassUntil`, `selectCards`.

## Work packages
- [x] Protocol: both sides, fixtures, contract test
- [x] Gateway: `AutoYields`, `PassUntil`, `Seat`. Test: `ScenarioFewerClicksTest`
- [x] Web: `PromptBar`, `PassUntil`, `PlayerArea`, settings, texts, Vitest
- [x] Scenario to try it by hand: `./scripts/dev.sh --scenario try-fewer-clicks`
- [x] `CHANGELOG.md`, `docs/playing.md`
- [x] `scripts/check.sh --full`
- [x] README screenshots checked: see open items

## Status log
- 2026-12-23: Phase created and built, after the owner chose from drafts.
- 2026-12-23: `scripts/check.sh --full` and CI passed on `claude/fewer-table-clicks`; pull request waits for the owner's OK.

## Open items
- README screenshots on the owner's machine (`browser-check --images`; Scryfall is blocked in the cloud workspace): the
  box at the bottom right has the new button *Pass until …* in the table images. Renew together with the open ones of
  the earlier phases.
