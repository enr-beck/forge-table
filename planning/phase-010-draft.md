# Phase 010 – Booster draft

## Scope
Friends can only play constructed decks they paste in. A booster draft (open packs, pick, pass, build a deck from the picks, play) is the classic way for a group to play on equal terms – and it should be reproducible: the same seed gives the same packs and AI picks, and seed plus pick log replays a whole draft.

- **Gateway:** draft pods with up to 8 seats (human or Forge AI drafter), lockstep picks, seed and pick log, deck submission from the pool, pairing into normal match rooms.
- **Protocol:** messages for create/join/leave a draft, seats, packs, picks, pool, deck submission, pairing; version 8.
- **Web:** draft lobby, draft screen, deck builder, pairing; pick log download.

Out of scope: sealed, cubes and custom drafts, Conspiracy-style "draft matters" cards, Commander drafts, multi-set blocks (one set for all packs), spectators.

## Decisions
- (filled in during the phase)

## Work packages
- [ ] Gateway: `forgetable.gateway.draft` (seeded randomness, Forge draft driver, pick log, replay) + JUnit tests (determinism, replay, pick validation, hidden info)
- [ ] Gateway: draft pods in the registry (codes, tokens, reconnect, AI takeover, pick timer, pairing into rooms) + JUnit tests
- [ ] Protocol: `packages/protocol` and `forgetable.gateway.protocol`, fixtures, contract test, version 8
- [ ] Web: draft lobby, draft screen, deck builder, pairing; texts in `i18n/de.json` and `en.json`, colours via `theme.css`; Vitest
- [ ] Playwright smoke test still green
- [ ] `CHANGELOG.md`, README ("Play a draft", replay), `.env.example`

## Status log
- 2026-12-18: Phase created (owner's prompt: reproducible draft, also with other human players).

## Open items
- (none yet)
