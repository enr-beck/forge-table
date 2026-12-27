---
name: protocol-change
description: Add or change a message or field of the wire protocol between gateway and web client - version number, every file to touch on the TypeScript and Java side, fixtures and tests. Use before any change to packages/protocol or forgetable.gateway.protocol, and when a merge needs the protocol renumbered.
---

# Change the protocol

1. **Version:** `cd <repo> && .claude/skills/protocol-change/protocol-version.sh` shows which numbers main and other open branches use and which one to take. Raise it once per phase, in both files: `packages/protocol/src/version.ts` and `ProtocolVersion.java`. Only additive changes within an unpushed version.

2. **Files**, in this order. Find the place with `grep -n` for a similar message, then read only that excerpt. Java paths are below `apps/gateway/src/main/java/forgetable/gateway/`.

   | What | Client → server | Server → client |
   |---|---|---|
   | TS type | `packages/protocol/src/messages.ts` | same |
   | Example message | `packages/protocol/src/fixtures.ts` (never edit `fixtures/*.json` by hand) | same |
   | Java type | `protocol/ClientAction.java` | `protocol/ServerMessage.java`, for game state `protocol/GameState.java` and its parts |
   | Translation | `server/RoomMessages.java`, `DeckMessages.java`, `DraftMessages.java` (one per topic), `server/PlayerActions.java` (clicks in a game) | `forge/ViewProjector.java` (state), `forge/CardStates.java` (one card), `forge/RequestMapper.java` (questions), `forge/JsonGuiRemote.java` (pushes) |
   | Web | the component that sends it | `apps/web/src/game/reducer.ts`, then the component |
   | Texts | `apps/web/src/i18n/en.json` and `de.json` | same |

3. **Hidden information:** for every new field sent to clients, ask: can it show something about a card this player may not see (name, id, count, colour)? Filter with Forge's visibility, and extend `HiddenInfoTest` if the field refers to cards.

4. **Check:** `.claude/skills/check/check.sh protocol` writes the fixtures and runs the protocol tests, contract test and `HiddenInfoTest`. Then a test of the behaviour itself: `check.sh java <Class>` and `check.sh web <file>`.

5. **Documents:** the "Protocol version N" line under `[Unreleased]` in `CHANGELOG.md`, and the phase file.

## Renumbering after a merge
Run `protocol-version.sh` and change only the two version files, the `CHANGELOG.md` line and the phase file; then `check.sh protocol`.
