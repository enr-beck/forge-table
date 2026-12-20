# Phase 049 – Sounds for game events

## Scope
Online, players often look at another browser tab while the opponent thinks, and miss that it is their turn or that
Forge waits for them. Short sounds (backlog, owner 2026-12-19) make that audible, plus a few game events.

- **Turn:** a chime when your turn begins, a soft tone when it passes to the opponent.
- **Attention:** a double ping when Forge waits for a decision of yours (a question, blockers, a yes/no or mulligan
  question, priority over an opponent's spell or ability) while you are not looking; in a background tab the title
  also says so.
- **Game events from Forge:** draws, damage to a player (spell/ability or combat, yours or theirs), countered spells.
- **End of game:** win and lose.
- **Setting:** *Sounds* on/off and volume.

Out of scope: sound per card type or land colour (Forge's own sound set), sounds in the draft, a sound when an
opponent's creature dies or a token is made.

## Decisions
- **Own sounds with Web Audio, no files; on at first, low volume** (owner, 2026-12-19, backlog). Default 30 %; the
  slider maps the percentage squared to the gain. Every sound is a few oscillators and short filtered noise
  (`apps/web/src/audio/soundPlayer.ts`).
- **What comes from where:** turn, attention and win/lose follow from today's messages (`activePlayerId`, `buttons`,
  `request`, stack, `gameOver`); draws, damage and countered spells come from Forge's game events, not from comparing
  two states (a smaller library is not always a draw).
- **Forge's events:** `ProtocolGuiGame.handleGameEvents` gets every batch Forge's `GameEventForwarder` flushes; `Seat`
  overrides it in its anonymous subclass and passes the batch to `JsonGuiRemote.gameEvents` → `GameEventFeed`.
  Draw = `GameEventCardChangeZone` library → hand (as Forge's own `EventVisualizer`, so tutoring to the hand counts
  too); damage = `GameEventPlayerDamaged` with its `combat` flag; countered = `GameEventSpellRemovedFromStack` for a
  stack item that had no `GameEventSpellResolved` (Forge fires that one also for a fizzled spell, then removes the item;
  a countered item is only removed). Checked in `MagicStack.resolveStack`/`finishResolving` and
  `CounterEffect.removeFromStack` (Forge 2.0.16).
- **Hidden information:** only kind, player id and a count per batch, never a card; draws and hand sizes are public.
- **Merging:** the gateway counts one kind per player per batch (seven cards drawn = one entry); the client plays a
  batch's kinds once and the same kind at most every 250 ms.
- **No replay after a reconnect:** `gameEvents` is not stored in `Seat`, and the client plays nothing for the first
  state of a game it sees (reload in the middle of a game).
- **Attention only when not looking:** the tab is hidden, or there was no click or key press for 4 s. Otherwise every
  question after your own click would ping. Not for a plain priority prompt with an empty stack (phase stops), not for
  a prompt auto-pass is about to pass, not for an order question the client answers itself, and not within 1.5 s after
  the your-turn chime.
- **Tab title:** in a background tab, *● Your turn – …* or *● You have priority – …* until the tab is looked at,
  also with sounds off. Texts reuse the phase 047 notices.
- **Autoplay:** browsers start audio only after a user gesture; the first click or key press in the tab creates the
  `AudioContext`. Before that nothing plays and nothing is queued.
- **Protocol:** version 43 (41 went to the coin flips, 42 to phase 048): new server message `gameEvents` (`GameEventEntry`: `kind`, `playerId`, `count`).
  Two other threads change the protocol in parallel: renumber just before merging.

## Work packages
- [x] Gateway: `GameEventFeed`, `JsonGuiRemote.gameEvents`, `Seat.handleGameEvents` + `ScenarioSoundsTest`
  (countered, damage by a spell, combat damage, draw)
- [x] Protocol: `packages/protocol` and `forgetable.gateway.protocol`, fixtures, contract test
- [x] Web: `game/sounds.ts` (which sound when, setting), `audio/soundPlayer.ts`, `useGameSounds`, settings group
  *Sound*, texts in `de.json` and `en.json`; tests `sounds.test.ts`, `useGameSounds.test.tsx`
- [x] Browser check: a game vs AI creates oscillators and noise after a click, no errors
- [x] Version, `CHANGELOG.md`, `docs/playing.md`
- [x] README screenshots checked: the settings popup is not in any of them, the table looks the same → current

## Status log
- 2026-12-20: Phase created and implemented. `ScenarioSoundsTest` green, web tests green, browser check: 10
  oscillators / 4 noise bursts by turn 4 of a game vs AI.

## Open items
- Listen on a real machine: volume balance between the sounds, whether draw and their-turn are too frequent.
