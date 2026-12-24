# Phase 087 – Hidden cards without their real id

## Scope
Finding H5 of the code review of 2026-12-23: the gateway sent Forge's card id for face-down cards too. It stays the same in every zone and follows the order of the deck list, so a browser could tell which card lies there, e.g. a morph that everybody had seen before it went back to the hand.

- **Substitute:** a player or spectator who may not identify a card gets a number of its own for it, everywhere an id is sent.
- **Way back:** clicks, targets, blocks and answers with that number work; the real id of a hidden card is refused like an unknown one.
- **Texts:** Forge's ids in texts ("Face-down creature (57)") go when they belong to a hidden card.

Out of scope: the other findings of the review.

## Decisions
- **Who may identify a card** is Forge's decision, as before: `mayView`, and for a face-down card also `canFaceDownBeShownTo` (`mayView` lets everybody see a face-down creature, as the nameless 2/2). Spectators never look below a face-down card.
- **Own numbers per viewer, not Forge's `CardView.getHiddenId`** (the review's idea): a card cast face down gets no new one, a missing one is answered with the real id, and it is the same for all viewers. Details in `learnings/forge.md`.
- **One place:** `forge/CardIds` translates in both directions, one object per seat and one for all spectators; `ViewProjector.cardId` / `isCardId` / `text` are its doors.
- **Range:** substitutes count down from -1,000,001; Forge's ids count up from 1, its helper cards have a few small negative ones.
- **How long a number lasts:** while the card lies hidden in the same zone. It belongs to the seat, not to the connection, so a reconnect keeps it. The next full state without the card forgets it; hidden again = a new number.
- **Old log lines after a reconnect** are translated again: the line from when the card was open keeps its text, without the id and the link to the card.
- **Client:** unchanged; it only compares ids.
- **Protocol:** unchanged (81), only other numbers are sent.

## Work packages
- [x] Test that shows the leak (failed on the old code)
- [x] Gateway: `CardIds`; all fields with a card id and Forge's texts
- [x] Tests: `HiddenCardIdsTest` (morph after a bounce, reconnect, combat, target, turning face up, exile twice, spectator); `HiddenInfoTest` and the fuzz bots check the id of every card (`MessageChecks.wrongCardId`)
- [x] Web client checked: arrows, animations, dragging, piles, skipped cards
- [x] Scenario to try it by hand: `./scripts/dev.sh --scenario try-permanent-hidden-ids`
- [x] `CHANGELOG.md`; statements in phases 007, 037 and 068 corrected
- [x] README screenshots checked

## Status log
- 2026-12-23: Phase created and implemented. README screenshots: nothing to renew for this phase (no change in `apps/web/src`).
- 2026-12-23: `scripts/check.sh --full` passed (410 gateway tests, 518 s on 4 cores); CI green for 7d99d01.

## Open items
- An own card that was hidden from its owner in exile and returns to the hand in the same state as a draw may be shown as drawn too: the client sees a new id in the hand (`drawnCards.ts`). Only a picture.
