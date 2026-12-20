# Phase 046 – Fixes from a test game against the AI

## Scope
The owner noted six things in a game against the AI (2026-12-20): no explanation for *Landfall*, an attacking creature
that did not look tapped, an emblem barely visible in the command zone, several explore questions that seemed to
overwrite each other (Amalia Benavides Aguirre with 4–5 life gains), no setting to skip ordering simultaneous
triggers, and life totals that are easy to miss.

- **Ability words:** the preview explains *Landfall*, *Threshold*, … below the keywords.
- **Emblems:** with their text, on the battlefield instead of in the command zone pile.
- **Explore questions:** the question comes with the revealed card.
- **Setting *Order simultaneous triggers myself*.**
- **Life totals:** larger.
- **Larger cards on a battlefield with few cards** (added later the same day): readable without enlarging them.
- **Buttons while declaring attackers and blockers** (added later the same day): say what they do; *Pass until end of turn* works there.

Out of scope: a different tap angle (see open items).

## Decisions
- **Ability words in the client:** Forge has no keyword or explanation for them (they have no rules meaning). The client finds them at the start of a paragraph of Forge's card text ("Landfall — …") and explains the common ones from the language files (`game/abilityWords.ts`, `abilityWord.<id>`). Display only; unknown words are skipped.
- **Emblem text:** Forge's Oracle text of an effect card is empty; for cards in the command zone without Oracle text the gateway sends `CardView.getText()`, the text Forge's own card view composes from the abilities.
- **Emblems on the battlefield:** they stay in the `command` zone of the state with `emblem: true` (Forge's `CardView.isEmblem`); `PlayerArea` lays them out with the other permanents (back row, right).
- **Explore questions:** in the gateway and in the browser the questions came one after another, each after its reveal (scenario `explore-emblem`, browser scene). What could not be told apart: the question in the middle of the table named the card only in its text, the card itself was only in the reveal dialog before. `prompt.shownCard` now carries a card Forge shows with a prompt when it is not in the state (same visibility as `shownCards`), and the question box shows it.
- **Trigger order:** the gateway marks Forge's `orderSimultaneousSa` question (`order` with the remember checkbox and only abilities as items) as `simultaneousAbilities`. With the setting off, the client answers it with Forge's order as given, like the other automatic answers (auto mana usage). Gateway unchanged otherwise.
- **Tapped attacker:** not reproduced. In the gateway scenarios (own and AI attackers) and in the browser the attacker is `tapped` right after attackers are declared and shows turned by 15° with a *Tapped* badge. Left as is; asked the owner for the card and situation.
- **Single row for few cards:** two rows limit a card to half the height of a player's half, even if one row is empty. `battlefieldLines` now puts lands, creatures and other permanents side by side in one row as long as the cards are at least 10 % larger that way, and leaves out empty rows. The number of rows is decided for the widest the cards get (all tapped, every creature alone), so tapping and combat never change it; a card is at most 240 px wide (`MAX_CARD`).
- **Declaring attackers:** Forge labels the buttons *OK* / *Alpha Strike* (*Call Back*). `buttons.attack` (protocol 39, 38 is already on main) tells the client that Forge's `InputAttack` is open; the client words the buttons by the number of attackers in the state. Forge passes by itself only at a priority prompt, so *Pass until end of turn* set the yield but the declaration kept waiting: the gateway now also presses OK there. The client greys the button at other questions (costs, targets, blocks) and once attackers are chosen, where it would be unclear whether they attack. The same for blockers (`buttons.block`, Forge's `InputBlock`, OK only: Forge has no second button there); the number of blockers is counted from the state's combat.
- **Protocol:** version 38 (37 is phase 045, merged first): `emblem` per card, `simultaneousAbilities` in `order`, `shownCard` in `prompt`.

## Work packages
- [x] Gateway: emblem text and flag, trigger-order flag, shown card with a prompt + `ScenarioEmblemTest`, assertions in `ScenarioStackTest` and `LibraryChoiceTest`
- [x] Protocol: `packages/protocol` and `forgetable.gateway.protocol`, fixtures, contract test
- [x] Web: ability words, emblems on the battlefield, card in the question box, setting, larger life totals; texts in `de.json` and `en.json`, colour in `theme.css`
- [x] Browser check (scene from a game state: landfall preview, emblem, explore questions, attack)
- [x] `CHANGELOG.md`, `docs/playing.md`
- [x] README screenshots renewed: `combat`, `stack-and-preview`, `text-cards` (life totals); `draft` and `deck-builder` are current

## Status log
- 2026-12-20: Phase created and implemented (first as 045, renumbered to 046 because PR 37 had claimed 045 and protocol 37). Full check green (406 web and protocol, 239 Java tests); landfall preview, emblem, explore questions with the card, attack and life totals looked at in the browser (scene from a game state). Screenshots: outdated (life totals), see open items.
- 2026-12-20: Merged to main (PR 39). README screenshots `combat`, `stack-and-preview` and `text-cards` renewed on the owner's machine with the same decks and styles; `draft` and `deck-builder` are current.
- 2026-12-20: Single row for few cards implemented; looked at in the browser at 1440 × 900 with 3 boards (cards 173 px wide early in the game, before about 75–100 px).
- 2026-12-20: Screenshots renewed with the single row (`combat`, `stack-and-preview`, `text-cards`), now with full boards and two players; new in the README: `commander`, `start`; new in `docs/playing.md`: `table-overview` (numbered areas), `colours`, `stops`, `backgrounds`. `draft` and `deck-builder` are current. Their scenes are in the repo (`apps/web/e2e/doc-images.ts`, run with `browser-check/doc-images.sh`).
- 2026-12-20: Buttons while declaring attackers and *Pass until end of turn* there (protocol 39); both looked at in the browser. Then the same for declaring blockers (owner). Screenshots: see open items.
- 2026-12-20: Merged with the scenes of the screenshots (PR 46): `combat` renewed with *Block (2)*; the other pictures still current.
- 2026-12-20: Review of PR 45: the changelog no longer promises a fixed number of rows (on crowded boards tapped or attacking creatures can still change it, as before PR 45) or a fixed card size in the single row. Tried keeping the stack's room free in the single row so its cards do not shrink while a spell is on the stack (173 → 111 px at 1440 × 900 with the stack left, partly from tapped lands); discarded with the owner: it cost about 250 px on every board, and in the `commander` and `text-cards` screenshots one row of about 120 px became two of about 95 px even without a stack.

## Open items
- Tapped attacker that looked untapped: waiting for the owner's card and situation. If 15° is too subtle, a larger `TAP_ANGLE` (`game/battlefield.ts` and `.card--tapped`) is a one-line change each.
