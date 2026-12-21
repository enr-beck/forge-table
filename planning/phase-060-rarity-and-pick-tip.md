# Phase 060 – Rarity label and Forge's pick tip

## Scope
Text cards did not show a card's set or rarity, and the draft score of phase 058 ignores what you picked so far. Both came up in the owner's review of phase 058.

- **Rarity label:** set code at the right of the type line on text cards, in the colour of the printing's rarity.
- **Pick tip:** the three cards Forge's draft AI would take from your pack in your place, counting your earlier picks and colours.

Out of scope: a numeric context score (Forge's `CardRanker.getScoresForPack` is private: only reflection or a Forge patch would reach it), the tip in sealed (no packs) and in the draft replay, rarity of the other face.

## Decisions
- **Label** (owner, 2026-12-21): a small label with the set code where printed cards have the set symbol; background in the rarity's colour (C black, U silver, R gold, M orange-red, S purple; L, T and ? neutral grey), tooltip with the rarity's name. Cards narrower than 6.5rem (CSS container query on `.card__face`) show only a dot. Colours `--color-rarity-*` in `theme.css`. Image cards are unchanged: the printed set symbol is on the image.
- **Rarity on table cards:** additive `rarity` in `CardState`, Forge's `CardStateView.getRarity()` short name; null when hidden or face down, like `setCode` (`HiddenInfoTest` checks both).
- **Pick tip display** (owner, decision card): medals 1–3 on Forge's top three, only in the pack, behind the same setting as the scores (*Card ratings in draft and sealed*).
- **Pick tip source:** `CardRanker.rankCardsInPack(pack, picks, colours, canAddMoreColors)`, the call `LimitedPlayerAI.chooseCard` makes. The colours come from Forge's `DeckColors`, filled the way the AI fills its own: after each pick in order, while it may still choose. `DeckColors` has a package-private constructor, so `DraftTips.Tipper` borrows the one of a throw-away `LimitedPlayerAI` (protected field `deckCols`). No randomness is drawn, so seeds and replays stay the same.
- **Protocol:** version 56: `rarity` in `CardState`, `topPicks` (pack indices, best first, at most 3) in `draftPack`. Only from the seat's own pack and picks.

## Work packages
- [x] Gateway: `ViewProjector` rarity, `DraftTips` + `DraftTipsTest`, `DraftPodTest` checks `topPicks`, `HiddenInfoTest` rarity
- [x] Protocol: both sides, fixtures, contract test
- [x] Web: `SetMark` in `Card.tsx`, `PickTipBadge`, texts in `de.json`/`en.json`, colours in `theme.css`; tests in `Card.test.tsx`, `DraftScreen.test.tsx`
- [x] Playwright smoke test still green (CI)
- [x] Version, `CHANGELOG.md`, `docs/playing.md`
- [x] README screenshots checked (`CLAUDE.md` section 9)

## Status log
- 2026-12-21: Phase created and built; protocol 56. `browser-check`: a Foundations draft (images off) shows medals 1–3 after four black-white picks on black and white cards and dots on the pool; a game against the AI shows labels MDD (basic, grey), SOS (mythic), HOB (rare), ECL (uncommon) on hand cards.
- 2026-12-21: README screenshots: `text-cards.webp` renewed (`doc-images.sh`; now with set labels and rarity dots); the others show card images, where nothing changed, and the pick tip is behind a setting that is off by default.
- 2026-12-21: Phase done. `scripts/check.sh --full` passed (293 gateway tests in 74 classes); CI green.
- 2026-12-21: Renumbered from 059 to 060 and to protocol 56 when merging main (main took 059 = scenario guides, protocol 55).

## Open items
- None.
