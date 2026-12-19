# Phase 029 – Opening hand large at the mulligan

## Scope
When Forge asks whether to keep the opening hand, the hand lies small at the bottom edge and has to be read card by
card with the mouse. The decision needs the whole hand at a glance.

- **Large hand:** while Forge's mulligan question is open, your hand cards lie large in the middle of the table,
  together with Forge's question (who goes first) and its two buttons (Keep / Mulligan).

Out of scope at first, then taken in by the owner's choice: choosing the cards for the bottom of the library after a mulligan (`InputLondonMulligan`).

## Decisions
- **Recognising the question:** the gateway reports the step as `buttons.mulligan`: `"keep"` from
  `instanceof InputConfirmMulligan`, `"bottom"` from `instanceof InputLondonMulligan`, otherwise null (not from the
  text or the button labels). `question` stays true for "keep", so older parts of the client keep working.
- **London mulligan in the same view:** Forge 2.0.16 asks for the bottom cards right after the new hand is drawn
  (`LondonMulligan.mulliganDraw`), before it asks *Keep?* again. Without it the large view would vanish in the middle
  of every mulligan, so it was proposed to the owner and built along (cards chosen so far marked from Forge's
  `selection.chosen`).
- **Cards:** the client shows your hand from the game state it already has (`me.hand`), no card data on top.
  Clicks go to Forge as `selectCard` as before (Serum Powder). While the large view is open, the hand at the bottom
  edge is empty.
- **Size:** the client tries every number of columns and takes the one with the largest card that fits the free
  space, so all 7 cards are visible without overlap; question and buttons have fixed room above and below.
- **Protocol:** version 27: `buttons.mulligan: "keep" | "bottom" | null` (both sides + contract test,
  `HiddenInfoTest`). No card data, so nothing new about hidden information.
- **Low windows:** while the box is open the table may shrink below its minimum height, so the box and its buttons
  stay inside the window.

## Work packages
- [x] Gateway: `JsonGuiRemote` reports `mulligan` + JUnit tests (`QuestionTest`, `MulliganTest`)
- [x] Protocol: `packages/protocol` and `forgetable.gateway.protocol`, fixtures, contract test
- [x] Web: `MulliganHand` in the table centre, hand at the bottom hidden meanwhile, texts in `i18n/de.json` and `en.json`, colours via `theme.css`
- [x] Playwright smoke test still green (its `answerFirst` now prefers answer buttons over the cards in a dialog)
- [x] Version, `CHANGELOG.md`, `docs/playing.md`
- [x] README screenshots checked, renewed if outdated (`CLAUDE.md` section 9)

## Status log
- 2026-12-19: Phase created.
- 2026-12-19: Gateway reports `buttons.mulligan` ("keep" / "bottom" / null), protocol 27. Forge asks for the bottom
  cards before asking *Keep?* again, so the owner chose to show that step in the same view. `MulliganHand` in the
  question box, sized by `game/handLayout.ts`; hand at the bottom edge empty meanwhile. `MulliganTest` (seeds
  default, 202, 7, random), `QuestionTest`, web tests for both steps. browser-check at 1440×900, 760×520 and
  1280×420: 7 cards without overlap, buttons inside the window, after a mulligan 6 cards, gone after *Keep*; hover
  preview works. `check.sh full` green (332 web tests, 152 Java tests in 42 classes), smoke test green.
  Screenshots current: none of the README images shows the mulligan, the rest of the table is unchanged.

## Open items
- None.
