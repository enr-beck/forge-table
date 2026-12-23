# Idea backlog

> Overview: [plan.md](plan.md). Created 2026-12-18 (during phase 007); seeded from the "Polish" row of the phase index and the open items of phases 003–007.

Only open ideas, grouped roughly by topic. An idea gets a phase number and its own phase file only when work on it starts; then it is removed here and listed under *Done and discarded* with "→ Phase NNN". Origin in parentheses (phase NNN = open item / out of scope there, owner = idea of the owner, friends = feedback from fellow players).

Format: `- [ ] **Short title** (origin): what and why, in 1–3 sentences; open questions if any.`

**A. At the table (web client)**
- [ ] **Timers / chess clock** (plan, phase 007 out of scope): optional time limit per player.
- [ ] **More tips from the AI** (phase 020): attacks, blocks, mulligan, targets of the suggested play, answers to the stack. Each needs its own question to Forge's AI (`AiAttackController`, `AiBlockController`, …) and a new check that the game stays unchanged and nothing hidden shows (`AiTipsTest`); an answer to the stack depends on what the opponent may hold more than a main phase does.
- [ ] **Reasons for the tip "play nothing"** (owner, phase 020): say why, card by card, e.g. "Grizzly Bears: wait for main phase 2" or "Shock: no good target". Forge has no reasons in words, only a keyword per checked card (`AiPlayDecision`: `WaitForMain2`, `WaitForCombat`, `CantAfford`, `TargetingFailed`, `WouldDestroyLegend`, …). The result of the AI does not carry it, so the gateway would ask for each hand card (`AiController.canPlaySa`, public; not tried yet), inside the same `GameMemento` as the tip. Often the keyword is only `CantPlayAi`: then keep the general text. Not worth it for "play this card": there it is almost always just `WillPlay`.
- [ ] **Show a library's top card when Forge reveals it** (owner, 2026-12-21, from phase 056): cards such as *Courser of Kruphix*, *Future Sight* or *Vizier of the Menagerie* let players look at or play with the top card of a library revealed; Forge then allows it in its visibility (`CardView.canBeShownTo` → `mayPlayerLook`), but our state never contains library cards (`ViewProjector`), so the card shows nowhere. Show it on the library pile for the players Forge allows, filtered with `gui.mayView` like other cards; `HiddenInfoTest` must check that the second card and the opponent's library stay hidden. Not meant: remembering a card revealed once (explore, scry by the opponent): Forge hides it again, and tracking whether it is still on top would be a rule of our own.
- [ ] **Explain technical terms in the deck guides** (owner, phase 044): words such as cascade, morph or annihilator mostly stand there without an explanation. Open: a short explanation in the text, or a hint on the word when pointing at or tapping it (the card preview already has Forge's keyword explanations, phase 025, `KeywordState`).
- [ ] **More of Forge's decks for the AI** (owner, phase 033): quest opponents' decks (`quest/duels`, `quest/challenges`; Forge reads them only through a loaded quest, `DeckProxy.getAllQuestEventAndChallenges()`) and Forge's random decks (colour, theme, archetype; `RandomDeckGenerator`).
- [ ] **Link keywords to the Comprehensive Rules** (owner, 2026-12-19): Forge's card scripts carry no rule numbers, but almost every keyword has its own section in the Comprehensive Rules (702.x, e.g. Flying = 702.9, Kicker = 702.33). A small table keyword → section would let the keyword list (phase 025, `KeywordState`) link to the rule; the links need the *Card overlay on right-click*, because the hover preview closes when the pointer leaves the card. Keyword only, without cost or amount: today `KeywordState.title` has them filled in ("Ward {2}"), so either send Forge's bare keyword name too (additive field, protocol change) or strip it in the client. Open: where the table lives (gateway or client), which rules URL to link (the official text is one long TXT/PDF without anchors per section; a site with per-rule anchors may be better), and how to keep the numbers current when Wizards renumbers. Optional later: the official rulings per card from Scryfall (`/cards/{id}/rulings`), fetched through the gateway like the images and cached.
- [ ] **More game modes from Forge** (Forge survey, 2026-12-19; Commander with 3–4 seats has its own entry): Forge's `GameType` also has Two-Headed Giant, Planechase, Archenemy, Vanguard and Gauntlet; drafts also as Winston or Commander draft. Commander for two players exists since phase 039 (command zone, tax, damage display), Brawl since phase 040, Oathbreaker and Tiny Leaders since phase 043, Momir Basic and MoJhoSto since phase 073; most of the others can reuse it.
- [ ] **Record and repeat clicks (macros)** (Forge survey, 2026-12-23): Forge can record a series of clicks and play it back (`IGameController.macros()`), e.g. for a combo repeated many times. Open: how recording and repeating look at the table.
- [ ] **Alphabetical order by German name** (phase 081): with German card names, the deck view, draft pool and deck lists still sort by the English name; only the card search sorts by the German one. Token names (*Goblin Token*) stay English too; Forge translates those word by word in its own client.
- [ ] **Achievements** (Forge survey, 2026-12-23): Forge counts them per game mode (`forge.localinstance.achievements`), per installation, not per player; ours would have to go with the personal code.
- [ ] **Watch a finished game again** (Forge survey, 2026-12-23): Forge has `gamemodes/replay`; not checked yet how complete it is and how it would keep hidden cards hidden.
**B. Gateway & protocol**
- [ ] **Explicit "reply accepted" message** (phase 004): the reply lifecycle relies on `invalid_reply` arriving before the next request. Only if dialogs flicker.
- [ ] **A land just tapped for mana stays marked as clickable** (phase 037, nightly fuzz run 2026-12-20): while paying, the `selection` after a click on a land can still list that land in `actionableIds` and `autoTapIds`, although the `state` before it says tapped (Stormcarved Coast, Breeding Pool). Clicking it again does nothing. The gateway passes on Forge's list (`PlayerControllerHuman.getActionableCards`, filled on the GUI thread while the game thread taps); whether it is only that timing is not checked.

- [ ] **Questions to a player who is out block the game** (FuzzTest, CI run 50836809631, 2026-12-21): with 3–4 players Forge still asks players who lost, e.g. it shows them the face-down cards of a player who leaves later (`Player.revealFaceDownCards` reveals to every registered player). If that player has left or no longer clicks, the game waits for them up to `FT_REPLY_TIMEOUT_SECONDS` (900 s). Open (owner): answer questions to an out player at once (they miss the reveal), or only when they have left the table, or end the game when the last human is out and gone, as Forge's own client does (`AbstractGuiGame.concede`, `AllHumansLost`).
- [ ] **A room whose humans are all out plays on** (2026-12-21): with 3–4 players the AI players finish the game on their own even when every human is out and has left; the room stays `PLAYING` and uses the host's CPU until then. Possibly together with the item above.


**C. Hosting & operations**
- [ ] **Fixed address / own domain** (plan, phase 006 out of scope): named Cloudflare tunnel instead of a new `trycloudflare.com` address on every start.
- [ ] **Permanent server** (plan → *Hosting*, options B/C): ≥ 4 GB RAM; measure the smallest working `-Xmx` first.
- [ ] **Access password on top of invite codes** (phase 006 out of scope).

**D. Tests & quality**
- [ ] **Play the `try-*` scenarios** (owner, phase 059, 2026-12-22): start each with `./scripts/dev.sh --scenario <name>`, follow the guide at the table, tick it here and note what does not fit. Or choose them in the browser: `./scripts/dev.sh --scenarios`. The first 17 are the newest (2026-12-23).
  - [ ] `try-zone-graveyard`: scry, surveil, mill, dredge, madness, cycling
  - [ ] `try-zone-exile`: cascade, discover, foretell, suspend, plot
  - [ ] `try-zone-outside`: wish from the sideboard, Cultivate, tutor
  - [ ] `try-combat-keywords`: first and double strike, deathtouch with trample, menace, extra combat
  - [ ] `try-combat-ninjutsu-fight`: ninjutsu, fight
  - [ ] `try-permanent-protection`: ward, hexproof, protection, indestructible, regeneration, split second, phasing
  - [ ] `try-permanent-creature-changes`: mutate, bestow, adapt, meld, monstrosity
  - [ ] `try-permanent-tokens`: Treasure, Clue, Food, Blood, landfall, proliferate, populate, amass
  - [ ] `try-cast-paying-more`: entwine, splice, replicate, escalate, sacrifice as a cost
  - [ ] `try-cast-other-versions`: overload, prototype, escape, cleave
  - [ ] `try-cast-mana-symbols`: Phyrexian, hybrid, snow, {C}
  - [ ] `try-rules-designations`: monarch, initiative and dungeon, the Ring
  - [ ] `try-rules-player-counters`: energy, poison, proliferate on players
  - [ ] `try-rules-state-based`: legend rule, toughness 0, counters cancelling, aura falling off, token leaving
  - [ ] `try-rules-turn-structure`: land per turn, triggers of both players, hand size, cumulative upkeep, echo
  - [ ] `try-rules-ways-to-win`: Thassa's Oracle, poison, empty library
  - [ ] `try-rules-commander`: command zone, commander tax
  - [ ] `try-cast-choices`: kicker, buyback, X, modes, divided damage, colour
  - [ ] `try-cast-paying`: mana pool, undo, Auto, convoke, echo
  - [ ] `try-rules-triggers`: trigger order, "you may", explore, emblem, sacrifice
  - [ ] `try-rules-chance`: coin flip, die, Chaos Orb
  - [ ] `try-permanent-card-states`: two faces, day, changed text, extra turn
  - [ ] `try-combat-attack-targets`: player, planeswalker or battle
  - [ ] `try-table-auto-pass`: when the game goes on by itself
  - [ ] `try-table-actions`: dragging, sorting the hand, draw offer
  - [ ] `try-rules-piles`: two piles
  - [ ] `try-permanent-class`: class levels
  - [ ] `try-combat-vehicle`: crewing vehicles
  - [ ] `try-rules-named-card`: chosen name and creature type
  - [ ] `try-cast-adventure-split`: adventure and split cards
  - [ ] `try-cast-storm`: storm copies with targets
  - [ ] `try-rules-voting`: voting
  - [ ] `try-cast-delve`: delve
  - [ ] `try-cast-alternative-cost`: emerge, Force of Will
  - [ ] `try-permanent-saga`: saga chapters
  - [ ] `try-table-big-board`: crowded table
  - [ ] `try-combat-trample`: trample, several blockers
  - [ ] `try-combat-trick`: trick after blocks
  - [ ] `try-rules-stack`: counterspell chain
  - [ ] `try-permanent-control`: equip, gain control, copy
  - [ ] `try-permanent-planeswalker`: loyalty abilities
  - [ ] `try-permanent-face-down`: face-down cards
  - [ ] `try-rules-replacement-order`: order of replacement effects
  - [ ] `try-rules-game-end`: end of a game
  - [ ] `try-table-artwork-only`: setting "Cards show"
  - [ ] `try-table-keyword-icons`: keyword icon styles
- [ ] **More scenarios to play by hand** (owner, phase 059, 2026-12-22): what is left of the 29 mechanics ranked for `try-*.txt` boards after the 17 boards of 2026-12-23:
  - Three players with goad and monarch: whom each creature attacks, who is goaded; the scenario quick start seats only two players (`RoomRegistry.startScenario`), so gateway work first.
  - A token swarm with copies (*Scute Swarm* at six lands); day and night with a werewolf; lifelink and drain together.
- [ ] **FuzzBot stops reading once it is out** (2026-12-21): in a Commander fuzz game a bot that lost returns at once (`outOfAGameThatGoesOn`), so a later question to it (a reveal, see B) is never answered and the other bot reports a stall. Let an out bot keep answering requests while another bot is still in (a counter shared by the bots of a game), once B is decided.
- [ ] **Play a whole game through the tunnel with friends** (phases 007, 008): manual check of drag & drop, stops and auto-pass over a real connection.
- [ ] **Renew the README screenshot `draft.webp`** (code review 2026-12-23, H3): it still shows the seed while picking, which is hidden now. Needs card images from Scryfall, so on the owner's machine: `.claude/skills/browser-check/doc-images.sh <scratchpad>/images`, then copy only `draft`.
- [ ] **Generate the last two README screenshots** (owner; after phase 020): all pictures in `docs/images/` except `draft` and `deck-builder` come from fixed boards since phase 046 (`apps/web/e2e/doc-images.ts`, skill `browser-check`). Open: scenes for these two, and a comparison that shows which views changed. The draft needs: a way to seed the server (today only tests and simulator use `GameSeed`; one generator per JVM is fine for a single game), fixed game steps, repeatable draft boosters and AI picks (not checked yet), no random or animated parts in the client. Before each photo the script checks that the expected cards are on the table and otherwise fails, because a Forge update or changed deck list can change the game; then pick another seed. Card images from the local cache, so it runs on the owner's machine, not in CI. Seed rather than recorded gateway messages: recordings lack new protocol fields. Afterwards shorten the screenshot rule in `CLAUDE.md` section 9 to: run it, look at the changed images, commit.

## Done and discarded
- **Guides for Forge's other preconstructed decks** (owner, phases 044 and 085) → Phase 085.
- **German card names** (Forge survey, 2026-12-23) → Phase 081: names only, rules texts stay English.
- **Card suggestions for a commander** (Forge survey, 2026-12-23) → Phase 079: button in the deck editor's card search.
- **Tutorial** (Forge survey, 2026-12-23) → Phase 080: Forge has one practice game, explained at our table with our own texts.
- **AI changes its deck between games** (Forge survey, 2026-12-23) → Phase 078.
- **Choose the themes of random draft sets** (Forge survey, 2026-12-23) → Phase 078, together with the reprint sets.
- **Momir Basic** (from *More game modes from Forge*) → Phase 073, together with MoJhoSto.
- **Huge boards can exhaust the gateway's memory** (sample deck *Bant Tokens*, 2026-12-20) → Phase 072: draw at `FT_MAX_PERMANENTS`.
- **More scenarios to play by hand**, most of the list (phase 059) → 2026-12-23, branch `claude/mechanic-scenarios`: menace, escalate, cascade and discover, triggers of both players, prototype, extra combat, split second, first strike with deathtouch and trample, surveil and scry, escape, a search with two destinations, sacrifice as a cost, poison with proliferate, winning without damage.
- **Exile until it leaves** (more scenarios to play by hand, phase 059) → Phase 068: cards a permanent exiled lie behind it, `try-exiled-with`.
- **`forgeStill…` tests for two older workarounds** (owner's rule, 2026-12-22) → `ForgeBugsTest` (puzzles Forge cannot set up, Flashback recursion).
- **State the minimum per target in `Distribute`** (phase 037) → Phase 066: field `least`.
- **Puzzle PS_ONE2 never starts** (FuzzTest, 2026-12-21) → fixed 2026-12-22: the four puzzles Forge 2.0.16 cannot set up (PS_ELD4, PS_NEO4, PS_ONE2, PS_THB4) are left out of the list (`Puzzles.BROKEN_IN_FORGE`).
- **Test scenarios in the browser** (owner, 2026-12-21) → Phase 066.
- **Load Forge's card scripts lazily** (phase 057) → Phase 062
- **Set code with rarity colour on text cards** and **Forge's pick tip counting earlier picks** (owner, 2026-12-21, after phase 058) → Phase 060.
- **Card ratings in draft and sealed** (owner) → Phase 058: Forge's raw pick score (`CardRanker.getRawScore`, fixed per card; not the per-pick context score), badge off by default, sort switch colour / score.
- **Current card text in the card overlay** (phase 048), **Colour and basic land type choices with symbols** (owner), **Coin flip banner can stay up** (PR #68), **Dice rolls and "flip onto the battlefield"** (Forge survey) → Phase 056.
- **Stop `HostedMatch` on room removal** (phase 005) → 2026-12-21, without a phase: needed after all, a Commander game whose humans were all out played on in the test JVM after its room was gone and broke `ScenarioStackTest.undoAManaAbility` (CI run 50795259353). `Room.close` ends a running game as Forge's client does (`setGameOver(AllHumansLost)` on the game thread, inputs released).
- **Drafts with several sets** (owner) → Phase 052: set mode one set / a set per round (host) / random (three different sets drawn from the seed, everyone opens the same set in a round, owner 2026-12-20); sealed opens two boosters of each round's set; the lobby shows the drawn sets with *Draw new sets*. Not built: a random draw per booster (Forge's chaos draft) and limiting the random pool (e.g. by years).
- **Puzzle mode** (Forge survey) → Phase 053: Forge's puzzles from `res/puzzle` (without the two HumanControl ones), list with search, difficulty filter and solved marks in the browser, one player against Forge's AI, goal and turn limit enforced by Forge's goal card.
- **Format filter for long choice lists** (owner) → 2026-12-20, without a phase: `format` in the `choose` request for card-name lists (`ChoiceFormat`: first of Standard, Pioneer, Modern, Legacy, Vintage in which the player's own deck is legal, Forge's `GameFormat.getFilterRules`), checkbox in `ChooseDialog`, names listed twice once (Forge reads only the name). The alternative "host sets a format for the room" was not needed.
- **More game state at the table** (Forge survey) → Phase 054: other face of double-faced cards and of your own face-down cards in preview and overlay, flip symbol, player counters, day/night, storm count, extra turn. Monarch, initiative, city's blessing and speed are Forge effect cards in the command zone and already show in its pile.
- **Sounds for game events** (owner) → Phase 049: Forge's events for draw, damage and countered spells (`gameEvents`), turn, attention and win/lose from the existing messages, Web Audio, setting with volume.
- **Card overlay on right-click** (owner) and **Small table actions Forge offers** (Forge survey) → Phase 048: overlay with image, rules text and keywords; draw offer; sorting the hand by dragging. "Attack with all" was already built in phase 046 (protocol 39). A stale open copy of **Drag the card itself, not a copy** (done in phase 045) was removed.
- **Spectators** (plan) → Phase 051.
- **Coin flips** (Forge survey) → 2026-12-20, without a phase: message `coinFlip` from Forge's `GameEventFlipCoin` (ProtocolGuiGame packs game events for remote clients and never calls `showCoinFlip`, so `Seat` picks the flips out of `handleGameEvents`); the coin spins at the table (`CoinFlip.tsx`). Dice rolls stay open.
- **Commander with more than two players** (plan, phase 007 out of scope) → Phase 050.
- **Favourite decks**, **Drag the card itself, not a copy**, **Several card backs** (owner) → Phase 045.
- **Brawl** (owner, from *More game modes from Forge*) → Phase 040: third room mode with Forge's Brawl rules and card pool, AI deck built by Forge.
- **Oathbreaker, Tiny Leaders** (owner, from *More game modes from Forge*) → Phase 043: two more room modes with Forge's rules, `Signature Spell` deck section, AI deck built by Forge.
- **Game log** (Forge survey) → Phase 036: Forge's log per player, filtered with Forge's visibility, panel at the table.
- **Commander for two players** (owner, Forge survey) → Phase 039: game mode per room, Commander section in deck lists, commander precons only in Commander, commander casts and damage at the table.
- **Forge's preconstructed decks** (owner) → Phase 033: quest and commander precons for the player and the AI, searchable, with Forge's formats.
- **Best of three can get stuck** and **Concede after reconnect without a winner** (phases 020, 025) → 2026-12-19, without a phase: a concede ran Forge's end of the game on the seat's thread while the game thread was still playing, and "next game" started the next game while the old game thread was still finishing. One `InputGate` per room now holds both back until the game thread waits; the winner comes from Forge's outcome. See `planning/learnings/gateway-tests.md`.
- **More background styles** (owner, after phase 027) → Phase 028: star chart, paper cut, illuminated manuscript, previews in the settings.
- **Background graphics in different styles, adjustable brightness** (owner) → Phase 027.
- **Filter saved decks by format** (owner) → Phase 024: chips with the legal formats per deck, filter above the list, same Forge checks as the editor.
- **Search in long choice lists** (owner) → Phase 023: search field in `ChooseDialog` from 15 options, names starting with the text first, at most 100 matches drawn. Format filter and duplicate names stay open (*Format filter for long choice lists*).
- **Explain keyword abilities in the card preview** (owner) → Phase 025.
- **AI level** (owner) → 2026-12-19, without a phase: Forge's profiles `Default`, `Hard` and `Hardest` on the start page (`AiLevels`). Not offered: `Cautious`, `Reckless` and `Experimental`, which are play styles, not levels; Forge has nothing easier than `Default`.
- **Start page for wide monitors** (owner) → 2026-12-19, without a phase: two columns from 64rem, three from 100rem.
- **Cards picked from the library cannot be clicked** (phase 021) → Phase 022: the offered cards are shown in the middle of the table, only to the player who chooses.
- **Table without the side bar** (owner) → Phase 021.
- **Tips from the AI** (owner) → Phase 020: *Tip* button for the own main phase; attacks, blocks, mulligan, targets and answers stay open (*More tips from the AI*).
- **First upkeep can still stop** (phase 008) → discarded, no change needed (2026-12-19): the client sends its stops with the first state, before the mulligan is answered, and stops that arrive while Forge already waits at a skipped phase end that wait (Forge 2.0.16 passes priority itself in `PlayerControllerHuman.applyYieldUpdate`). Covered by `PhaseStopsTest.stopsThatArriveLateEndTheWaitingPrompt`.
- **Deck management** (plan) → Phase 016: saved decks in the browser, editor with Forge card search and Forge format legality.
- **Illegal combat damage split** (phase 003) → Phase 014: the gateway refuses what Forge's desktop dialog would refuse.
- **Formatter and linter** (owner, phase 007) → Phase 013: ESLint, Prettier, `.editorconfig` and Spotless for Java.
- **Opponent's face-down cards clickable** (phase 004) → Phase 013: creatures on the battlefield always worked; cards face down in exile were refused.
- **Readable counter names** (phase 004) → Phase 013: Forge sends `+1/+1` already, only our test data said `P1P1`; common names are translated.
- **Sealed and best-of-three** (phase 010 open items) → Phase 012: sealed pods, matches of up to three games with sideboarding, standings.
- **Booster draft** (owner) → Phase 010: draft with friends and AI drafters, seed + pick log for replays, deck building, play the drafted decks.
- **Games with a seed** (owner) → Phase 008: for the AI-vs-AI simulator and the gateway's game tests. Seeds per room were not built: Forge has one random generator per JVM, shared by all rooms; that would need a Forge patch.
- **Card images** (plan, phase 004) → Phase 009: Scryfall images through the gateway with a disk cache, text fallback, large preview.
- **Combat badge covers card text** (phase 007) → Phase 007: badges moved into their own strip at the card bottom.
- **Two *Undo* buttons** (phase 007) → Phase 007: own button removed; Forge's second button reads *Undo* exactly when undo is possible.
- **Play against an AI with a random deck** (owner) → 2026-12-19, without a phase: choice on the start page, drawn from all `decks/*.txt` in the browser; the deck is not named, it shows at the table.
- **Node.js 20 deprecation warning in CI** (owner) → 2026-12-19, without a phase: `actions/upload-artifact@v7` (v5 still ran on Node.js 20).
- **Tests for heartbeat close and rate-limit close** (phase 005) → 2026-12-19, without a phase: `ConnectionLimitsTest`.
- **Show the damage each blocker needs** (phase 014) → Phase 017: shown per creature, and the dialog starts with Forge's automatic split.
- **Per-card auto-yield** (phase 008) → Phase 018.
- **Pass until the stack is empty** (phase 008) → Phase 019.
- **Scry lists the whole library** (phase 022) → Phase 026: only the looked-at cards, each to the top or the bottom.
