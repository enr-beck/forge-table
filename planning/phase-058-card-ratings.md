# Phase 058 – Card ratings in draft and sealed

## Scope
Players cannot tell how strong a card is in its set while drafting or building from a sealed pool. Forge's draft AI picks by a per-set score; showing that score (optionally) helps new players.

- **Score:** Forge's pick score per card in packs, pools, the deck builder and the draft replay.
- **Sorting:** pack and pool sorted by colour (as before) or by score.

Out of scope: our own rating, the context score with earlier picks and colours, cube rankings (the gateway has no cube drafts yet), ratings in the Bo3 sideboarding dialog and the constructed deck editor.

## Decisions
- **Source:** `CardRanker.getRawScore(PaperCard)` (owner): 0–100, from the per-set pick lists in `res/draft/rankings/*.rnk`, the score Forge's draft AI picks by. Not `getScoresForPack`, which counts earlier picks and colours and changes every pick. Rounded to a whole number in `DraftCards.rating`; Forge's negative `SCORE_UNPICKABLE` (basic lands, unranked cards) becomes `null`.
- **Setting:** *Card ratings in draft and sealed* in the settings popup, off by default so numbers don't steer a draft among friends (owner). Stored like the other table options (`forge-table.showRatings`).
- **Sorting** (owner, 2026-12-21, decision card): a switch *Sort: Colour / Score* above the pack and the deck builder, only while ratings are shown; colour stays the default. Ties keep the colour order. Stored as `forge-table.sortByRating`.
- **Badge:** bottom left of the card (beside power/toughness on text cards, over the artist line on images), dark plate with gold figures (`--color-rating-*` in `theme.css`); the tooltip says it is the score in this set.
- **Relative to the set:** said in the setting's hint and in `docs/playing.md` (an 80 in one set is not an 80 in another; only how early a card is picked, not whether it fits the deck).
- **Protocol:** version 53: optional `rating` (number or null) in `DraftCard`. `DraftCard` also carries card search, card lookup and Bo3 sideboarding, so those get the field too (public card data); the client shows it only in draft screens. `HiddenInfoTest` unchanged and green: the score belongs to a card the player already receives.
- **Thread safety:** `DraftRankCache` loads Forge's rankings lazily without a lock; Forge's own AI drafters call it the same way from several pods, so the gateway does nothing extra.

## Work packages
- [x] Gateway: `DraftCards.rating` + `DraftCardsTest` (Baneslayer Angel #1 in M21 = 100, last of M21 ≈ 0, Plains null, a real pack scores 0–100)
- [x] Protocol: `packages/protocol` and `forgetable.gateway.protocol`, fixtures (Grizzly Bears 31, Liliana null), contract test
- [x] Web: `DraftRatings.tsx` (context, badge, sort switch), `draft.ts` `byRating`/`packOrder`/`poolOrder`, setting, texts in `i18n/de.json` and `en.json`, colours via `theme.css`; tests in `draft.test.ts`, `DraftScreen.test.tsx`
- [x] Playwright smoke test still green (CI)
- [x] Version, `CHANGELOG.md`, `docs/playing.md`
- [x] README screenshots checked (`CLAUDE.md` section 9)

## Status log
- 2026-12-21: Phase created after phase 056 was merged; protocol 53.
- 2026-12-21: Built. `browser-check` scene: a Foundations draft shows 14 scores in the first pack (no basic land in it), *Score* sorts them 89 … 1; a sealed pool shows 72 scores in the deck builder. README screenshots current: the ratings are off by default, so `draft.webp` and `deck-builder.webp` look the same; those two have no scene in `doc-images.ts` and were last taken before phase 055.
- 2026-12-21: Phase done. `scripts/check.sh --full` passed (290 gateway tests in 73 classes, 508 web tests); CI green on the branch.
- 2026-12-21: Renumbered from 057 to 058 when merging main (main took 057 = faster CI); protocol stays 53 (main is at 52).

## Open items
- `draft.webp` and `deck-builder.webp` have no scene in `apps/web/e2e/doc-images.ts`; when they are renewed, the draft one could show the scores.
