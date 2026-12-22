# Phase 064 – Movable panels

## Scope
The game log, the stack, the scenario guide and Forge's question dialogs sit at fixed places over the table and can
cover cards, arrows or life totals. The owner wants to move them out of the way (feedback from playing `try-stack`).

- **Game log:** drag by its title bar.
- **Stack:** drag by its head, collapsed or open.
- **Scenario guide:** drag by its title bar.
- **Forge's question dialogs** (`RequestDialog`: choose cards, distribute damage, order, confirm, …): drag by the
  head, without the dimmed backdrop hiding the board while you decide.
- **Positions remembered** in the browser per panel; a double-click on the title bar puts a panel back, and
  *Settings → Reset panel positions* puts all of them back.

Out of scope: resizing panels, docking/snapping, moving the hand or battlefields, our own dialogs (settings, concede,
game over, draw offer), the card preview and notices.

## Decisions
- **Only the client:** a pure display change in `apps/web`; no rules, nothing sent to the gateway.
- **One hook for all panels** (e.g. `useDraggablePanel(key)`): pointer events on the handle, position as an offset
  from the panel's default place, clamped so the whole panel stays inside its bounds (the table for log and stack, the page below the header
  for the guide, the window for questions), or at their top-left edge if it is larger (also after a resize). Moves
  are followed on `window`, not with pointer capture: a quick first move can leave the handle, and capture would
  steal the click from buttons in the title bar (close, copy). Moves under 4 px stay clicks (collapsed stack).
- **Storage:** `localStorage`, one key per panel (`forge-table.panel.<name>`), like the phase stops; unreadable values
  fall back to the default place.
- **Question dialogs share one position**, so the next question appears where the last one was left. The board stays
  visible (no dimmed backdrop) once the dialog was moved; until then it looks as today. Clicks beside it still do
  nothing (Forge waits for the answer).
- **Touch:** pointer events cover mouse and touch alike.
- **Protocol:** unchanged.

## Work packages
- [x] Web: drag hook with clamping and storage + Vitest
- [x] Web: game log, stack, scenario guide, question dialogs use it; double-click resets
- [x] Web: *Reset panel positions* in the settings; texts in `i18n/de.json` and `en.json`, colours via `theme.css`
- [x] Scenario to try it by hand (`CLAUDE.md` section 8): `./scripts/dev.sh --scenario <name>` (`try-stack` for
      log and stack, `choose-color` for a question; no new file needed)
- [ ] Playwright smoke test still green
- [x] `CHANGELOG.md`, `docs/playing.md`
- [ ] README screenshots checked, renewed if outdated (`CLAUDE.md` section 9)

## Status log
- 2026-12-22: Phase created (062 is taken by the open branch `claude/phase-062-lazy-card-scripts`). Owner chose:
  game log, stack, scenario guide and Forge's question dialogs; positions remembered, with reset.
- 2026-12-22: Built: `useDraggablePanel` + `game/panelPosition.ts`, used by the four panels; settings button; the
  auto-pass hint now also names the stop after blocks (missed in PR #94). `browser-check` scene (choose-color board):
  log dragged, clamped below the header, kept after reload, reset from the settings; question dialog moved, board not
  dimmed. It first found that a quick first move left the handle before capture (fixed: window listeners).
  `check.sh web` green.
- 2026-12-22: Merged main (PR #96): its settings phase took the number 063, so this phase became 064. Conflicts
  resolved: the panel reset button sits on the *Table* page after the notice time; the auto-pass hint keeps main's
  waiting time and the sentence about the stop after blocks.
- 2026-12-22: Release 0.2.0 prepared on `claude/release-0.2.0` (based on this branch): versions, CHANGELOG section,
  README/docs screenshots renewed (all nine scenes of `doc-images.ts`: new header, *Offer draw*, keyword icons).
  `draft` and `deck-builder` have no scene and stay as they are.
- 2026-12-22 (after release 0.2.0, branch `claude/doc-images-draft`): `draft` and `deck-builder` got a scene in
  `doc-images.ts` (Foundations, seed C06135565C9BA72B, 8 seats, scores and tips on, deck from *Suggest deck*);
  both pictures renewed. All README screenshots current.

## Open items
- Owner to try it at the table (`./scripts/dev.sh --scenario try-stack`, `--scenario choose-color`).
