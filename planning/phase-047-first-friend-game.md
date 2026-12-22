# Phase 047 – Feedback from the first game with a friend

## Scope
The owner collected fourteen points after the first online game with a friend (2026-12-20): prompts that keep coming
for a card that can always be activated, drag targets that light up for cards that are no target, no way to change
the deck in the room and no deck-size check in Constructed, boxes that stay after they were answered or while the
opponent acts, the game log in the wrong order, one background setting for both halves, the stack opening for the
own ability alone, no notice when it is your turn or when an opponent's action gives you priority, and the order of
library and graveyard.

- **Skip a card for this turn:** in the prompt box, for cards whose abilities keep giving you priority (*Case of the Uneaten Feast*).
- **Drag targets:** only Forge's possible targets of the dragged card light up and accept it; elsewhere nothing happens.
- **Room:** change the deck there like on the start page (own decks, sample decks); Constructed rooms check Forge's deck rules (60 cards, 4 copies).
- **Mulligan and questions:** the box closes once answered.
- **Waiting:** the prompt box shows no OK/Cancel buttons while the opponent has priority.
- **Game log:** newest entry first, as a setting (owner, during the phase).
- **Backgrounds per player:** each player's choice is drawn on their half, for everyone.
- **Stack:** a stack with only your own spells and abilities stays collapsed.
- **Notices:** a short banner "Your turn" and "You have priority" (after an opponent's spell or ability); gone after a moment or with your next action.
- **Library and graveyard:** setting for their order, graveyard in the library's old place by default.
- **Play or draw:** answered, no change (see decisions).

Out of scope: skipping for more than one turn (Forge's auto-yield covers stack items already).

## Decisions
- **Play or draw before the hand:** correct. The starting player is chosen before the opening hands are drawn (Comprehensive Rules 103.1–103.5), Forge asks in that order too.
- **Skip a card for this turn:** client only. Forge's actionable list (`selection.actionableIds`) leaves out mana abilities; when every actionable card is one the player skipped this turn, the client treats the priority prompt like `autoPass`/`autoEndMain` and passes. The list of skipped cards is forgotten when the turn changes. Offered in the prompt box for actionable cards outside the hand (abilities of permanents, graveyard, command zone) while you have priority.
- **Drag targets from Forge:** the gateway sends, with each selection while Forge waits for priority, the possible targets of each actionable hand card (`dropTargets`): for every spell ability of the card and its sub-abilities, `TargetRestrictions.getAllCandidates`, the same walk Forge's AI uses (`ComputerUtilAbility.isFullyTargetable`). Modal spells (charms) choose their mode on casting and are left out, as are cards where Forge throws: no entry = any card or player accepts the drop, as before. Only cards and players in the player's state are listed.
- **Constructed deck size:** the minimum of Forge's Constructed deck format (60) in `GameModes.deckProblem`. Only the size: Forge's full check also limits copies to four, which the gateway's test decks ("30 Mountain, 30 Raging Goblin") and casual decks use on purpose. The room sends a typed or picked deck by itself once the text rests (800 ms), so the verdict shows without a button; the start page already shows Forge's format reasons ("too few cards") below the deck text (phase 038).
- **Background per player:** `SeatState.background` (`style`, `motif`), set with `setBackground` like the card back (phase 045); brightness stays a local setting. The client draws each half with its owner's choice; seats without one use the viewer's own setting.
- **Room deck:** `DeckSelect` moved out of the start page into `components/decks/` and is used in the lobby too; the *Use this deck* button is gone.
- **Answered questions:** `PromptBar` remembers the buttons object a question was answered with and keeps the box closed until Forge sends new buttons (a new object). While the priority prompt stands and somebody else has priority, the bar shows only *Waiting …* and, since the merge with the attack/block buttons, *Pass until end of turn* (main made it count while waiting).
- **Notices:** `game/notices.ts` decides once per occasion (turn number, stack item id); not while the client is about to auto-pass.
- **Table options:** log order and pile order in `game/tableOptions.ts` (localStorage, on by default); the pile order counts for both players.
- **Own stack collapsed:** while every item on the stack is the player's own and nothing on it is offered as a target, the stack shows only a small header that opens it; auto-yield stays reachable there. Changed 2026-12-22 (owner): it starts open and can be folded (phase 066).
- **Protocol:** version 40 (39 went to the attack/block buttons, merged to main first): `dropTargets` in `selection`, `background` in `SeatState`, client message `setBackground`.

## Work packages
- [x] Gateway: `DropTargetFinder`, Constructed deck size, `setBackground` + `ScenarioDropTargetsTest`, `RoomRegistryTest`
- [x] Protocol: `packages/protocol` and `forgetable.gateway.protocol`, fixtures, contract test, `HiddenInfoTest`
- [x] Web: skip for this turn, drop targets, room deck select, question box closing, waiting prompt, log order setting, backgrounds per player, collapsed own stack, notices, pile order setting; texts in `de.json` and `en.json`, colours via `theme.css`
- [ ] Playwright smoke test still green (CI)
- [x] Version, `CHANGELOG.md`, `docs/playing.md`
- [x] README screenshots checked: `combat`, `stack-and-preview` and `text-cards` are outdated (pile order, log order), see open items; `draft` and `deck-builder` are current

## Status log
- 2026-12-20: Phase created; questions settled with the owner (stack: the stack panel; library/graveyard: setting, swapped by default; Constructed: reject; skip: in the prompt box). Log order became a setting on the owner's request during the phase.
- 2026-12-20: Implemented. `check.sh full` green (243 Java tests in 62 classes; 426 web and protocol tests after the last fix). Browser check from the `drop-targets` scenario: *Your turn* banner shows, Shock dropped on the hexproof Gladecover Scout does nothing, dropped on Grizzly Bears kills them; it also showed the *Tip* / *Pass until end of turn* buttons still visible while waiting (`hidden` lost against `display: flex`), fixed. Screenshots: outdated, see open items.
- 2026-12-20: After the merge: the prompt box showed no buttons for anybody when a game started with a priority prompt (all documentation scenes stalled): Forge's `hasPriority` flag is set only after a round of priority. The gateway now reports Forge's priority player (`ViewProjector.hasPriority`, `ScenarioPriorityTest`; `planning/learnings/forge.md`).
- 2026-12-20: README screenshots renewed (all scenes of `apps/web/e2e/doc-images.ts`): `combat`, `colours`, `commander`, `backgrounds`, `table-overview`, `text-cards`, `stack-and-preview` (graveyard before the library, log newest first, *Skip this turn* in the prompt box); `start` and `stops` unchanged. The scenes open a collapsed own-only stack, and in `backgrounds` both players choose the style, since each half now shows its own player's choice.
- 2026-12-21: *Skip this turn* passes also with the settings *Auto-pass* and *End my main phase* off (owner); the rule for the draw in main phases stays. Test in `useAutoPass.test.tsx`.

## Open items
- None.
