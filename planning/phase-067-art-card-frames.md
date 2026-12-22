# Phase 067 – Art-only cards like printed cards

## Scope
With "Cards show: only the artwork" the face did not look like the full card images: the text scaled with 10 % of the
card's width (names and rules text far too large on big battlefield cards, piles showed "Fore | Fore | Forest"), the
frame had no colour, and a card without rules text had no text box (owner, with screenshots).

- **Proportions:** name bar, artwork (Scryfall's art crop), type bar, text box and P/T box at the corner, all sizes in
  `cqi` of the card's width like the print on an image.
- **Frame colour:** as on a printed card of today, from Forge's colours.
- **Bars:** name/cost, type/set, text box and P/T half transparent over the frame; the text box is always there.

Out of scope: frame colour for draft and deck-list cards (`DraftCard` has no `frameColors`; they keep the plain frame),
special frames (sagas, planeswalkers, enchantment nyx, devoid).

## Decisions
- **Colour source:** Forge's `CardDetailUtil.getBorderColors` (the colours of its own card frames, from
  `CardStateView.getColors`, so colour-changing effects count), not the mana cost.
- **Modern frame, in the gateway (`CardFrame`):** Forge's renderer only blends up to three colours. Compared with the
  full Scryfall images: two or more colours are gold (`M`) unless Forge's `ManaCost.hasHybrid()`, then split (`RW`);
  a colourless land (Forge: `LAND`) shows the colours of the mana it makes (`origProduceMana`, already used by
  `CardColors`): one colour, two split, three or more gold, none brown (`L`); other colourless cards grey (`C`). A
  display convention of printed cards, no rules; the client only maps letters to `--color-frame-*`.
- **Hidden information:** null for hidden cards (`HiddenInfoTest` field list); a face-down card shows Forge's
  face-down state, which has no colours, so `C` (asserted in `HiddenInfoTest`).
- **Protocol:** version 60 (59 was on main, unreleased): `CardState.frameColors` (additive).

## Work packages
- [x] Gateway: `CardFrame`, `ViewProjector` fills `frameColors`; `HiddenInfoTest` extended
- [x] Protocol: `packages/protocol` and `forgetable.gateway.protocol`, fixtures, contract test
- [x] Web: `TextCardFace` frame style and text box, CSS in `cqi`, colours `--color-frame-*` in `theme.css`; Vitest
- [x] Scenario to try it by hand: `./scripts/dev.sh --scenario try-artwork-only` (now with gold, hybrid, dual land, artifact)
- [ ] Playwright smoke test still green (CI)
- [x] Version, `CHANGELOG.md`, `docs/playing.md`
- [x] README screenshots checked: none shows the art-only face, so current

## Status log
- 2026-12-22: Phase created. Layout, frame colours and bars done; compared in the browser with the full images
  (`browser-check --images`, multicoloured board). `check.sh protocol` (17 Java tests incl. contract and
  `HiddenInfoTest`), Card Vitest (33) and lint green; `scripts/check.sh` green (604 web tests, 17 Java tests).

## Open items
- `CardFrame` has no JUnit test of its own (needs a real `CardStateView`); a scenario test could check `frameColors`
  for a gold, a hybrid card and a dual land.
- Draft and deck lists: `DraftCard.frameColors` if the plain frame there bothers.
