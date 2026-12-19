# Phase 025 – Keyword explanations in the card preview

## Scope
Players who do not know every keyword ability have to look them up elsewhere. The large card preview at the table now lists the card's current keywords, each with Forge's short explanation.

- **Gateway:** the keywords of every visible card's current state, as Forge names and explains them (`CardStateView.getKeywords()` → `KeywordView`: title and reminder text, costs and amounts filled in), including keywords granted during the game.
- **Web:** a list beside the large preview (`CardPreview` in `CardImages.tsx`), on the side towards the middle of the screen.

Out of scope: draft, deck building and draft replay (their cards are not game cards, so they carry no keywords); translation of Forge's texts.

## Decisions
- **Texts** (owner, 2026-12-19, backlog): Forge's English title and reminder text, no translation; only the heading of the list is translated.
- **Where** (owner, 2026-12-19, backlog): at the table only for now, any card (not only creatures).
- **Transport** (owner, 2026-12-19): a field `keywords` on `CardState`, filled whenever the card's face is visible (same rule as name and text), instead of a separate request on hover.
- **Layout** (owner, 2026-12-19): a column beside the image on the side towards the middle of the screen, top-aligned with the preview.
- **Which keywords:** all of Forge's current keywords of the shown face except those without a title (Forge's internal `UNDEFINED` keywords); the same title and text are listed once. Keywords without a reminder text show only the title.
- **Piles:** two otherwise identical permanents with different keywords (one granted flying) are no longer drawn as one pile.
- **Protocol:** version 25: new `KeywordState { title, reminder }`, new field `CardState.keywords` (empty when hidden). `HiddenInfoTest` checks that hidden cards carry none.

## Work packages
- [x] Gateway: `ViewProjector.keywords` (translation only) + JUnit test
- [x] Protocol: `packages/protocol` and `forgetable.gateway.protocol`, fixtures, contract test, `HiddenInfoTest`
- [x] Web: list in `CardPreview`, pile key, texts in `i18n/de.json` and `en.json`, colours via `theme.css`
- [x] Playwright smoke test still green (CI)
- [x] Version, `CHANGELOG.md`, `docs/playing.md`
- [x] README screenshots checked, renewed if outdated (`CLAUDE.md` section 9)

## Status log
- 2026-12-19: Phase created; transport and layout decided by the owner.
- 2026-12-19: Implemented. `check.sh full` green (139 Java tests, 268 web tests); `HiddenInfoTest` also with `-Dtest.seed=202` and `7`. Browser check: Goblin Guide shows *Haste* with its reminder text beside the preview, towards the middle. Screenshots current: `stack-and-preview.jpg` shows a Saga without keywords, the other images show no preview.

- 2026-12-19: CI green (run 50449322365; the gateway job passed on rerun after one unrelated `RoomGameTest` failure, now in the backlog).

- 2026-12-19: Merged main; renumbered from phase 023 to 025 (023 = choice search on main, 024 = deck format filter in PR 11). Protocol stays 24 until merge.
- 2026-12-19: Merged main again after PR 11 (phase 024, protocol 24); protocol now 25.

## Open items
- Optional: renew `stack-and-preview.jpg` with a card that has keywords, so the README shows the list (needs Scryfall images, owner's machine).
