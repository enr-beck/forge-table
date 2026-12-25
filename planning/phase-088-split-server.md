# Phase 088 – Split the gateway's server classes

## Scope
`Session`, `Seat`, `Room`, `RoomRegistry` and `DraftPod` had grown to 490–970 lines each, with chains of 25 and more message types in one method. Package 3 of the code analysis of 2026-12-25 splits them into plain classes, without changing what the gateway does.

- **Session:** room, deck and draft messages each in a class of their own; the penalty for a wrong code in one place.
- **Seat:** when an action runs (`SeatActions`) and what it does in Forge (`PlayerActions`) leave the seat; a refused action is a `RoomException`, turned into the error message in one place.
- **Room and RoomRegistry:** building Forge's match (`MatchStarter`), the session tokens of rooms and drafts (`SeatTokens`), the AI's decks (`AiDecks`).
- **DraftPod:** the lobby's choices with their checks (`DraftOptions`), the standings (`PodStandings`), decks from the pool (`PoolDeckBuilder`).

Out of scope: `ViewProjector`, `JsonGuiRemote`, `RequestMapper` (package 4 of the analysis); a common base class for rooms and pods or their seats, which look alike but lock and behave differently.

## Decisions
- **Locks:** the order stays as written in `Room`'s Javadoc (pod, registry, room, a seat's message order, spectators' feed). The new classes have no locks of their own; each says who calls it under which lock.
- **Protocol:** unchanged.
- **Forgotten messages:** a message or action nobody handles was ignored silently. Now it is an error, and a test goes through all types.

## Work packages
- [x] DraftPod: `DraftOptions`, `PodStandings`, `PoolDeckBuilder`
- [x] Room, RoomRegistry: `MatchStarter`, `SeatTokens`, `AiDecks`
- [x] Seat: `SeatActions`, `PlayerActions`
- [x] Session: `RoomMessages`, `DeckMessages`, `DraftMessages`
- [x] Tests: every message and action type is handled, standings
- [x] `check.sh --full`

## Status log
- 2026-12-25: Phase created and implemented. `DraftPod` 935 → 624 lines, `Room` 974 → 853, `RoomRegistry` 592 → 466, `Seat` 837 → 324, `Session` 493 → 157; the rest is in the new classes, none above 315 lines. No change for players, so no changelog entry, scenario or protocol version. README screenshots: current as before, the web client is untouched.

## Open items
- None.
