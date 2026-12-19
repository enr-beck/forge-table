# Phase 021 – Table without the side bar

## Scope
The side bar takes 15rem of width, and what matters (phase, priority, stack) is read far away from the cards. Its contents move to where the player looks, and the table gets the full width.

- **Middle strip:** the phase icons above (opponent's turn) and below (own turn) the line between the two halves, the current phase highlighted; they are still the switches for the stops. The turn number is at the edge of this strip.
- **Header:** current phase, active player, *Concede*.
- **Priority:** the name badge of the player with priority is marked.
- **Bottom right:** Forge's prompt with its two buttons, *Tip* and *Pass until end of turn*.
- **Stack:** at the edge of the table, only while something is on it; setting *Stack* left/right instead of *Side bar*.
- **Auto-yields:** taken back in the settings.

Out of scope: new phase stops or pass functions.

## Decisions
- **Places (owner):** as above; *Concede* is away from *OK*, so that it is not hit by accident.
- **Protocol:** version 22 (both sides + contract test): `hasPriority` per player (`PlayerView.getHasPriority()`, public information) and `priority` in `prompt`: Forge's plain priority prompt, whose lines (priority, turn, phase, stack) the table shows elsewhere. The client then shows a short sentence; Forge's text stays as its tooltip, because it can also name day/night and the storm count.
- **Priority during resolution:** Forge's flag stays with whoever passed last; while a spell or ability resolves the gateway marks nobody (`MagicStack.isResolving`).
- **Old prompts:** Forge leaves its priority prompt standing after a pass. "You have priority." is therefore shown only while the state says so, otherwise "Waiting …".
- **Nothing covers cards for good:** your back row keeps clear of the prompt box, and while the stack is shown all rows keep clear of it. Cards move only if there is no room otherwise (flexible spacers in the rows).
- **Turn number on the edge opposite the stack**, so that the stack never covers it.
- **Setting:** the stored value of *Side bar* is kept (same key), whoever had it on the right gets the stack on the right.

## Work packages
- [x] Protocol 22: both sides, fixtures, contract test, `HiddenInfoTest`; test in a real game that the marked player is the one Forge asks
- [x] Web: middle strip, header, badge, prompt box, stack, settings; texts in `i18n/de.json` and `en.json`, colours via `theme.css`
- [x] Looked at in the browser (`browser-check`), Playwright smoke test green
- [x] `CHANGELOG.md`, `docs/playing.md`, backlog
- [x] README screenshots checked, renewed if outdated (`CLAUDE.md` section 9)

## Status log
- 2026-12-19: Phase created.

- 2026-12-19: Protocol 22, gateway, web client and docs done. Real games: at every priority prompt the asked player is the marked one (`PhaseStopsTest`, `AutoPassTest`, also with a filled stack), and both players see each change (`RoomGameTest`). Looked at in the browser at 1280×800 and 1440×900, against the AI and with two players; that showed the two priority problems under *Decisions*. Playwright smoke test green.
- 2026-12-19: `check.sh full` green.
- 2026-12-19: README screenshots renewed: `combat.jpg`, `stack-and-preview.jpg`, `text-cards.jpg`; the draft images are not affected.

## Open items
- Day/night and the storm count are only in the tooltip of "You have priority.".
