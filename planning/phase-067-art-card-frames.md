# Phase 067 – Art-only cards like printed cards

## Scope
With "Cards show: only the artwork" the face did not look like the full card images: the text scaled with 10 % of the
card's width (names and rules text far too large on big battlefield cards, piles showed "Fore | Fore | Forest"), the
frame had no colour, and a card without rules text had no text box (owner, with screenshots).

- **Proportions:** name bar, artwork (Scryfall's art crop), type bar, text box and P/T box at the corner, all sizes in
  `cqi` of the card's width like the print on an image.
- **Frame colour:** as on a printed card of today, from Forge's colours.
- **Bars:** name/cost, type/set, text box and P/T half transparent over the frame; the text box is always there.
- **Symbols and halves (owner, second round):** {T} and mana symbols in rules text, centred digits in small cost
  chips, split cards with both halves (no summed cost), adventure cards with the adventure on the left.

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
- **Halves:** told apart as Forge's own renderer does (`FCardImageRenderer`): `isSplitCard` with left/right split
  states, `hasSecondaryState() || hasPreparedSpell()` for adventures. Order "card, then adventure" by Forge's state
  name (`Secondary`, `PreparedSpell`), since the shown state is the adventure while the card is on one. A split card's
  frame is split into its halves' colours (`CardFrame.split`). None for face-down cards.
- **Symbols:** `ManaSymbol` in `ManaCost.tsx` for costs and texts; {T}/{Q} as our own arrow SVG, hybrid as a circle
  split into the two `--color-mana-*`, Phyrexian with Φ.
- **Artwork from a regular printing (owner):** the art face always asks for the standard art (`cardImageUrl(card,
  true, "art")`): Secret Lair or showcase art crops carry text and frames of their own. The set mark still names
  Forge's printing. "Standard card art" now only applies to whole cards (hint text says so).
- **Protocol:** version 60 (59 was on main, unreleased): `CardState.frameColors`, `layout`, `parts`,
  `CardFace.frameColors` (additive; fixtures: two prompts showing *Fire // Ice* and *Brazen Borrower*).

## Work packages
- [x] Gateway: `CardFrame`, `ViewProjector` fills `frameColors`; `HiddenInfoTest` extended
- [x] Protocol: `packages/protocol` and `forgetable.gateway.protocol`, fixtures, contract test
- [x] Web: `TextCardFace` frame style and text box, CSS in `cqi`, colours `--color-frame-*` in `theme.css`; Vitest
- [x] Scenario to try it by hand: `./scripts/dev.sh --scenario try-artwork-only` (now with gold, hybrid, dual land, artifact),
  `./scripts/dev.sh --scenario try-adventure-split` (halves)
- [ ] Playwright smoke test still green (CI)
- [x] Version, `CHANGELOG.md`, `docs/playing.md`
- [x] README screenshots checked: `text-cards.webp` renewed (symbols in texts), the others show full images

## Status log
- 2026-12-22: Phase created. Layout, frame colours and bars done; compared in the browser with the full images
  (`browser-check --images`, multicoloured board). `check.sh protocol` (17 Java tests incl. contract and
  `HiddenInfoTest`), Card Vitest (33) and lint green; `scripts/check.sh` green (604 web tests, 17 Java tests).
- 2026-12-22: Second round: symbols in texts, centred cost digits, split and adventure halves (protocol `layout`,
  `parts`). Checked zoomed in the browser (`try-adventure-split`); Card Vitest 36 green. Small text faces stack an
  adventure above the card's text. README image `text-cards.webp` renewed (symbols in texts), the others current.
- 2026-12-22: Third round (owner): symbols in text centred on the line (`vertical-align: middle`), art face always
  from a regular printing. Checked zoomed in (art and text mode).
- 2026-12-22: Fourth round (owner): split cards turned like the printed card (landscape halves with their half of the
  art, rotated a quarter), in art and text mode. `CardFrame` now has a scenario test (`ScenarioCardDisplayTest`).
- 2026-12-22: Fifth round (owner: all search hits looked white in the deck editor): `DraftCard.frameColors`
  (protocol 62) from `CardFrame.of(PaperCard)`, a card of the printing outside any game; deck editor search, draft
  and sealed now have coloured frames. `DraftCardsTest` and `draft.test.ts` cover it.

## Open items
- The large preview with images off draws the adventure columns over the whole height; fine, but could share it.
