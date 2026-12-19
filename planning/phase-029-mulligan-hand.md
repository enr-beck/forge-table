# Phase 029 – Opening hand large at the mulligan

## Scope
When Forge asks whether to keep the opening hand, the hand lies small at the bottom edge and has to be read card by
card with the mouse. The decision needs the whole hand at a glance.

- **Large hand:** while Forge's mulligan question is open, your hand cards lie large in the middle of the table,
  together with Forge's question (who goes first) and its two buttons (Keep / Mulligan).

Out of scope: choosing the cards that go under the library after a mulligan (`InputLondonMulligan`); see open items.

## Decisions
- **Recognising the question:** the gateway reports it as `buttons.mulligan`, from `instanceof InputConfirmMulligan`
  (not from the text or the button labels). `question` stays true for it, so older parts of the client keep working.
- **Cards:** the client shows your hand from the game state it already has (`me.hand`), no card data on top.
  Clicks go to Forge as `selectCard` as before (Serum Powder). While the large view is open, the hand at the bottom
  edge is empty.
- **Size:** the client tries every number of columns and takes the one with the largest card that fits the free
  space, so all 7 cards are visible without overlap; question and buttons have fixed room above and below.
- **Protocol:** version 27: `buttons.mulligan` (both sides + contract test, `HiddenInfoTest`). No card data, so
  nothing new about hidden information.

## Work packages
- [ ] Gateway: `JsonGuiRemote` reports `mulligan` + JUnit test (`QuestionTest`)
- [ ] Protocol: `packages/protocol` and `forgetable.gateway.protocol`, fixtures, contract test
- [ ] Web: `MulliganHand` in the table centre, hand at the bottom hidden meanwhile, texts in `i18n/de.json` and `en.json`, colours via `theme.css`
- [ ] Playwright smoke test still green
- [ ] Version, `CHANGELOG.md`, `docs/playing.md`
- [ ] README screenshots checked, renewed if outdated (`CLAUDE.md` section 9)

## Status log
- 2026-12-19: Phase created.

## Open items
- London mulligan (choose the cards for the bottom of the library) could use the same view; proposed to the owner.
