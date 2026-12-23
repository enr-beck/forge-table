# Phase 068 – Cards in exile under the card that exiled them

## Scope
A *Banisher Priest* or *Oblivion Ring* exiles a card until it leaves, but the table did not show which permanent
holds which card: the card only appeared in its owner's exile pile (owner; backlog "Exile until it leaves").

- **Gateway:** `CardState.exiledCardIds`, Forge's `CardView.getExiledCards()` (only cards still in exile).
- **Web:** a copy of each such card lies behind its permanent like an attachment, faded, to look at (preview,
  right-click); the card stays in its exile pile.

Out of scope: arrows between the exile pile and the permanent; telling "until it leaves" apart from permanent exile.

## Decisions
- **Source:** Forge's `getExiledCards`, the list its own card detail shows ("Exiled: …"). Forge keeps it for every
  exile by a permanent's effect, not only "until it leaves" (a *Bojuka Bog* would show the graveyard it exiled);
  the view has no duration to tell them apart, and showing what Forge links is in line with its own client.
- **Only ids:** the exiled cards come with their exile zone, filtered there (a face-down card stays hidden); the
  gateway sends only ids of cards in exile, so an id tells nothing new. (Corrected in phase 087: the real id
  did identify a face-down card; it is now a substitute, the same as in the exile zone.) `HiddenInfoTest`: empty for hidden cards.
- **Layout:** the copy gets `attachedToId` of its permanent and goes through `battlefieldRows` like an aura (behind,
  30 % strip), untapped; the slot keeps the card's id (it is not on the battlefield, so no clash in the row).
- **Protocol:** version 60 (still not on main), additive.

## Work packages
- [x] Gateway: `ViewProjector.exiledCardIds`; scenario test `ScenarioCardDisplayTest` (`card-display.txt`, Forge's
  `|Id:` / `|ExiledWith:`), `HiddenInfoTest`
- [x] Protocol: `packages/protocol` and `forgetable.gateway.protocol`, fixtures, contract test
- [x] Web: `PlayerArea` (`exiledCopies`, `cardsById` from `GameTable`), CSS `.exiled-under`, texts `card.exiledWith`;
  GameTable test
- [x] Scenario to try it by hand: `./scripts/dev.sh --scenario try-exiled-with`
- [ ] Playwright smoke test still green (CI)
- [x] Version, `CHANGELOG.md`, `docs/playing.md`
- [x] README screenshots checked: none shows a card in exile under a permanent

## Status log
- 2026-12-22: Phase created and done in one go on `claude/art-card-frames` (with phase 067). Checked in the browser
  (Banisher Priest with a face-up and a face-down card, preview on pointing). `scripts/check.sh` green.

## Open items
- Clicking the copy does nothing; if Forge ever offers an exiled card for a choice, the card in the exile pile takes it.
