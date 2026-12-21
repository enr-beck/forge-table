# Changelog

All notable changes to this project are documented here.
The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project uses [Semantic Versioning](https://semver.org/).

## [Unreleased]

### Added
- **Sounds:** short sounds made in the browser (no sound files) when your turn begins and when it passes to the opponent, when Forge waits for you while you are in another tab or have not clicked for a few seconds (a question, blockers, an opponent's spell to respond to), for draws, damage by spells and in combat, countered spells, and winning or losing. In a background tab the tab title also shows when it is your move. *Settings → Sound*: on or off and the volume (on at 30 % by default). Browsers play sound only after the first click in the tab (phase 049).
- **Card overlay on right-click:** right-click a card (also the context menu key, or a long press where the browser supports it) to see it large until you close it: the image with the card's name, cost, type, rules text and power/toughness as selectable text beside it, and the keyword explanations. Works at the table, in drafts and in the deck lists; the browser's right-click menu is off at the table (phase 048).
- **Offer a draw:** *Offer draw* in the header asks the other player; if they accept, the game ends without a winner. Forge's AI always declines (phase 048).
- **Sort your hand:** drag a hand card onto another one to move it there, also cards you cannot play right now (phase 048).
- **Coin flips at the table:** when a card flips a coin, a coin spins in the middle of the table and lands on heads or tails, with who flipped it; at the start of a match it shows who won the toss and decides who goes first. Before, a flip only showed in its result.
- **Commander, Brawl and Oathbreaker with 3 or 4 players:** on the start page, *Players* sets the number of seats for these modes. Against the AI every other seat is an AI player; with friends, the room's creator can fill free seats with the AI. Forge's rules for the player count apply (e.g. Brawl 30 life with more than two players), one game per room. At the table your half stays large at the bottom; the opponents sit side by side at the top in turn order, the active one (or the one you are attacking) large, the others narrower. ⤢ keeps one large (phase 050).
- **Choose whom to attack:** while declaring attackers, click an opponent (or their planeswalker or battle), then the creatures that attack them; or drag a creature onto the opponent, planeswalker or battle. Arrows show who attacks whom (phase 050).
- **Players who are out keep watching:** with more than two players, a player who lost stays at the table, dimmed and marked *Out of the game*, and may leave with *Leave table* without changing the game for the others (phase 050).
- **New sample decks Gruul Trample Pump, Naya Legendary Lifegain, Abzan Lifegain Planeswalkers, Mono Black Demon Control, Naya Counters and Boros Planeswalker Control** (Standard): *Gruul Trample Pump* attacks with cheap trampling creatures and one-mana pump spells and flings a big creature at the opponent with Burn Together; *Naya Legendary Lifegain* fills the board with legendary creatures that gain life and turns every gain into counters and free spells; *Abzan Lifegain Planeswalkers* links planeswalkers and enchantments so that every loyalty ability gains life and every gain adds loyalty; *Mono Black Demon Control* takes cards from the opponent's hand, removes every creature and wins with Bloodletter of Aclazotz and Unstoppable Slasher; *Naya Counters* puts +1/+1 counters on the whole team at the beginning of every combat; *Boros Planeswalker Control* clears the board with Day of Judgment and Pinnacle Starcage and wins with planeswalkers and their tokens.
- **Skip a card for this turn:** when a permanent's ability can always be activated (e.g. *Case of the Uneaten Feast*), Forge stops for you at every step. The prompt box now offers *Skip this turn: <card>*; until the turn ends, when only skipped cards could do something, priority is passed for you as with *Auto-pass* (phase 047).
- **Notices at the table:** a short banner *Your turn* when your turn begins, and *You have priority* with the spell or ability when an opponent's spell or ability gives you a chance to respond. It disappears after a moment or with your next action (phase 047).
- **Change the deck in the room:** the room offers your decks and the sample decks like the start page; a picked or typed deck is checked by the gateway as soon as you stop typing (phase 047).
- **Setting *Game log: newest entries at the top*** (on by default) and **setting *Graveyard before the library*** (on by default; off = the old order) (phase 047).
- **New sample decks Bant Tokens, Naya Rabbits and Jeskai Enchantments** (Standard): *Bant Tokens* turns every land and token into more tokens with enchantments, Doubling Season and Oko; *Naya Rabbits* floods the board with Hare Apparent and brings the Hares back with Raise the Past; *Jeskai Enchantments* has no creature cards and wins with enchantments, planeswalkers and their tokens.
- **Favourite decks:** mark decks with the star in **My decks**, in the sample deck list and in Forge's decks. Favourites come first there and in their own group in the deck lists of the start page. The AI can play **a random favourite**: one of your favourites that fits the game mode, a new one each game (phase 045).
- **Card backs** (settings): choose the back of your hidden cards from six designs of our own (*Classic*, *Woodblock*, *Star chart*, *Manuscript*, *Five colours*, *Single colour*). Like a sleeve, the opponent sees your hidden cards with your back, and you see theirs with their back (phase 045).
- **Ability words explained:** the card preview explains ability words such as *Landfall*, *Threshold* or *Raid* below the keywords, in English and German. Forge does not list them as keywords, because they have no rules meaning of their own (phase 046).
- **Setting *Order simultaneous triggers myself*** (on by default): off, your abilities that trigger at the same time go on the stack in the order Forge lists them, without asking. Other order questions are still asked (phase 046).
- **Notes on your own decks:** the deck editor has a **Notes** field, e.g. for how to play the deck. The notes are saved with the deck in this browser and show in **My decks** and below the chosen deck on the start page (phase 044).
- **How to play Forge's Commander decks:** all 184 of Forge's Commander decks have a short guide in English and German: plan, key cards and tips (phase 044).
- **Oathbreaker and Tiny Leaders (two players):** two more game modes on the start page, with Forge's rules. *Oathbreaker:* 20 life, a planeswalker as oathbreaker and an instant or sorcery as signature spell both start in the command zone; the signature spell can be cast only while your oathbreaker is on the battlefield and goes back to the command zone afterwards; commander tax on both, no commander damage. A deck has 60 cards: the oathbreaker under `Commander`, the signature spell under a new `Signature Spell` line, 58 more cards; Forge checks it (singleton, the oathbreaker's colours, Forge's Oathbreaker card pool). *Tiny Leaders:* 25 life, no commander damage, 50 cards with the commander, every card with mana value 3 or less, Forge's Tiny Leaders banned list. Forge has no preconstructed decks for either, so the AI plays a deck Forge builds around a random commander unless you give it one. The deck editor has a *Signature spell* section (**→S**) once a deck has a commander; **My decks** shows both as formats for decks with a commander (phase 043).
- **View a deck's cards:** **View cards** next to the deck list on the start page, on a deck in Forge's decks, in **My decks** and in the sample deck list shows the deck's cards: commander, main deck by card type (creatures, instants, lands, …), sideboard, each card once with its number of copies, with the large preview on hover. Cards Forge does not know are named below (phase 041).
- **How to play the sample decks:** each sample deck has a short guide in English and German: its plan, the key cards and tips for the opening hand and the game. It shows on the start page below the chosen sample deck and in the list under **Copy a sample deck…**.
- **AI tournament** (for developers): `mvn exec:exec@tournament` lets Forge's AI play every sample deck against every other one and reports the win rates (phase 042).
- **Brawl (two players):** a third game mode on the start page. Forge plays its Brawl rules: 25 life, the commander (a legendary creature or a planeswalker) starts in the command zone and gets more expensive each time it is cast, no commander damage, the first mulligan is free. Decks use the `Commander` section like Commander decks; Forge checks them (100 cards, one copy of each card except basic lands, the commander's colours, every card in Forge's Brawl card pool). Forge has no preconstructed Brawl decks, so the AI plays a deck Forge builds around a random Brawl commander unless you give it one. **My decks** and the deck editor show *Brawl* as a format for decks with a commander (phase 040).
- **Commander (two players):** choose **Commander** as the game mode on the start page, then play a Commander deck against the AI or a friend. Forge plays its Commander rules: 40 life, the commander starts in the command zone and can be cast from there (it gets more expensive each time), commander damage. The player area shows how often a commander was cast and the commander damage taken. Both decks must pass Forge's Commander check; the AI plays a random Commander deck from Forge unless you choose one (phase 039).
- **Commander decks:** a line `Commander` in a deck list starts the Commander section, like `Sideboard`. The deck editor has a Commander section (**→C** moves a card there), and **My decks** shows such decks as legal in *Commander* (phase 039).
- **Why a deck is not legal:** each deck in **My decks**, in the deck editor and under the deck field on the start page has *Why not in the other formats?*: Forge's reason for every format the deck is not legal in, e.g. the cards that are banned or not in the format's sets, unknown cards or too few cards (phase 038).
- **Sample decks with colours and formats:** **Copy a sample deck…** in **My decks** opens a list of the sample decks with their colours as mana symbols, the formats Forge finds them legal in, why not in the others, and filters by format and colour (phase 038).
- **Deck checked while you edit:** the deck editor and the deck fields on the start page show the deck's colours and legal formats as soon as you stop typing, for your own lists too (phase 038).
- **Clearer playable cards:** cards you can play or use now glow in a brighter green that pulses slowly, instead of a thin green frame. Your other hand cards are dimmed meanwhile, and playable hand cards stick out a little further (setting *Lift playable hand cards*, on by default).
- **Standard card art** (settings): show every card in a regular printing instead of Secret Lair, promo, showcase or borderless versions. Forge picks the printing; only the picture changes. Off by default.
- **Game log:** the **Game log** button in the header opens Forge's log of the game at the table: spells cast, attacks and blocks, damage, cards dying, turn by turn, so you can look up what the opponent did. Each player sees only what they may know. Hovering a line about a card shows the card (phase 036).
- **Filter decks by colour:** **My decks** and Forge's decks dialog have colour buttons (white, blue, black, red, green, colourless): show decks with all the chosen colours, or with *Exactly these colours* only those. Each deck in **My decks** now shows its colours, as Forge works them out from the main deck (phase 035).
- **Forge's decks:** the 505 preconstructed decks and 184 Commander decks that ship with Forge, in a dialog with search (name, set, description) and a format filter. Each deck shows its set and year, colours and the formats Forge finds it legal in. Play one yourself (**Forge's decks…** next to the deck list), give one to the AI or let the AI play a random one legal in a chosen format, or copy one into **My decks** to edit it (phase 033).
- Scenario tests: gateway games that start from a Forge game state (puzzle format), one small test per Forge decision: modal spells, X costs, "may" triggers, kicker and buyback, colour, card name and creature type, sacrifice, coin flips, modal double-faced cards, flashback, counterspells, mana pool, undo, convoke, trigger order, attacking planeswalkers and battles (phase 034).
- Setting `FT_START_STATE` (default empty; tests and visual checks only): every game starts from this Forge game-state file.
- Regression tests from seeds: `AiVsAiGoldenTest` replays AI-vs-AI games for fixed seeds and compares them with checked-in game logs (phase 031).
- AI-vs-AI simulator: `-Dsim.log=<file>` writes Forge's whole game log as JSON Lines; the same seed gives the same log (phase 030). CI keeps the log of its simulated game.
- Replay a draft in the browser: open a downloaded pick log under **Replay a draft** and step through it pick by pick, with every seat's pack, picks and pool (phase 015).
- Setting `FT_MAX_DRAFT_REPLAYS` (default 2): most draft replays running at the same time.
- Play vs AI: the AI can play a random sample deck, a new one every game
- Play vs AI: choose how strong the AI plays (normal, hard, very hard)
- **My decks:** save your own decks in the browser, then pick them on the start page for yourself or the AI. New, import from a text list or a sample deck, duplicate, delete, copy as text.
- **Deck editor:** search Forge's card database by name, type or rules text, filter by colour and by format, add cards to the main deck or the sideboard, or edit the text list directly. Forge checks the deck for the chosen format (Standard, Pioneer, Modern, Legacy, Vintage, Pauper, …) while you edit.
- Setting `FT_CARD_SEARCH_LIMIT` (default 60): most cards one card search returns.
- **My decks:** each deck shows the formats Forge finds it legal in, and the list can be filtered by format (phase 024).
- Backgrounds can show mana symbols instead of landscapes, large or as a pattern, in every style (*Background motif* in the settings)
- Four more background styles: *Woodblock print*, *Pixel art*, *Old map* and *Stained glass* (phase 027)
- Three more background styles: *Star chart*, *Paper cut* and *Illuminated manuscript* (phase 028)
- The settings show the background styles as small pictures in your deck's colours (phase 028)
- Setting *Background brightness*
- Combat damage: the dialog shows the lethal damage for each creature and starts with Forge's automatic split
- Auto-yield: *Always pass* on an ability on the stack lets Forge pass for it from then on; the list in the settings takes it back
- *Pass until the stack is empty* below the stack; it stops if an opponent casts a spell or attacks you
- Drag and drop: a copy of the card follows the mouse pointer
- *Tip* button: in your own main phase, Forge's AI shows what it would play in your place, also in games against friends. Your opponent sees that you took a tip, not which one.
- Setting `FT_TIP_TIMEOUT_MS` (default 2000): how long the AI may think about a tip.
- Setting `FT_GAME_THREAD_WAIT_SECONDS` (default 10): how long a concede or "next game" waits for Forge to stand still before it goes ahead anyway.
- Long choice lists (from 15 options, e.g. "choose a land card name" for *Petrified Hamlet*) have a search field: names starting with the text come first, at most 100 matches are drawn, and only the list scrolls (phase 023).
- The large card preview at the table lists the card's keywords with Forge's short explanation (e.g. *Haste – This creature can attack and {T} as soon as it comes under your control.*), including keywords the card gained during the game (phase 025)
- Mulligan: your opening hand lies large in the middle of the table, with Forge's question (who goes first) and the buttons *Keep* and *Mulligan*; after a mulligan you also choose the cards for the bottom of your library there (phase 029)

### Changed
- **Drag targets:** while you drag a card from your hand, only the cards and players Forge would accept as its targets light up and take it; a creature spell lights up only your battlefield. Dropped anywhere else, nothing happens (phase 047).
- **Constructed rooms need 60 cards:** a deck with fewer cards is refused with the reason (Forge's minimum for Constructed; the number of copies is not limited) (phase 047).
- **Backgrounds per player:** your background choice is drawn on your half for the opponent too, and their half shows theirs. *Off* still switches both halves off for you (phase 047).
- **Answered questions close:** the mulligan box and yes/no questions close as soon as you answer, instead of staying until Forge's next prompt. While somebody else has priority, the prompt box shows only *Pass until end of turn* (phase 047).
- **Your own stack stays small:** when only your own spells and abilities are on the stack, it shows a small header *Stack (n, all yours)* that opens the list (phase 047).
- **Larger cards on a battlefield with few cards:** they lie in a single row (lands, creatures, other permanents) over the whole height of your half, so you can read them without enlarging them. Once that no longer makes them clearly larger, creatures and lands get their own rows as before. Tapping and attacking never change whether the cards lie in a single row; in a full single row, tapped cards and the stack while it is shown take some room, so the cards can get a little smaller then.
- **Dragging a card:** the card itself leaves its place and hangs under the pointer where you grabbed it, half transparent so the target stays visible; the gap stays until you drop it or let go. The same for creatures dragged onto an attacker (phase 045).
- **Sample decks named after their play style:** e.g. *Izzet Control* instead of *Izzet*, *Rakdos Lizards* instead of *Rakdos*. The files in `decks/` are renamed too: if you set `FT_AI_DECK` to one of them, adjust the path (the default is now `mono-green-landfall.txt`). Where a type or theme drives the cards, the name says so: *Mono Black Demon Midrange*, *Mono White Hero Auras*, *Golgari Demon Midrange*, *Bant Artifact Ramp*, *Dimir Graveyard Midrange*, *Mardu Planeswalker Control*, *Izzet Spells Control*. A sample deck marked as favourite under its old name has to be marked again.
- Tapped cards are turned slightly (15°) instead of lying on their side, so they take less room and stay readable
- The start page uses the width of large monitors: the deck on the left, the ways to play beside it
- The table has no side bar any more and uses the full width: phases and their stops in the middle between the two halves, phase and active player in the header, Forge's prompt and buttons at the bottom right, the stack at the edge only while something is on it, *Concede* in the header
- The name badge of the player with priority is marked
- Setting *Side bar* is now *Stack*: the edge the stack is shown at
- **Emblems** (e.g. from a planeswalker's ultimate) lie with your other permanents on the battlefield, with their text, instead of in the small command zone pile (phase 046).
- **Questions about a revealed card** show that card: e.g. after an explore, *Put Opt in your graveyard?* comes with *Opt*, so several explores in a row can be told apart (phase 046).
- **Life totals** are larger, with a red ring (phase 046).
- Protocol version 44 (new: `seats` in `createRoom`, `fillWithAi`, `out` per player; 43: `gameEvents`; 42: `offerDraw`, `answerDraw` and `reorderHand` actions, `drawOffer`; 41: `coinFlip`; 40: `dropTargets` in `selection`, `setBackground` and `background` per seat in `room`; 39: `attack` and `block` in `buttons`; 38: `emblem` per card, `simultaneousAbilities` in the `order` request, `shownCard` in `prompt`; 37: `setCardBack`, `cardBack` per seat in `room`; 36: game modes `oathbreaker` and `tinyLeaders`; 35: `lookupCards`/`cardLookup`; 34: game mode `brawl`; 33: `mode` in `createRoom` and `room`, `commanders` and `commanderDamage` per player, `commander` per precon; 32: `unknownCards`, `problems` and `formatProblems` in `deckLegality`; 31: `shownCards` in the `choose` and `order` requests; 30: `gameLog`; 29: `colors` in `deckLegality`; before that, 28 – `mulligan` in `buttons`, `keywords` per card, `hasPriority` per player, `priority` in `prompt`, `shownCards` in `selection`, `askTip`/`tip`, `tipTaken`, `tip` in `buttons`, `arrange` request with `arrangement` reply, `replayDraft`/`draftReplay`, `searchCards`/`cardSearch`, `getDeckFormats`/`deckFormats`, `checkDeck`/`deckCheck`, `aiLevel` in `createRoom`, `checkDeckFormats`/`deckLegality`, `getPrecons`/`precons`, `getPreconDeck`/`preconDeck`)
- Sample decks are listed without "Standard" in the name; the simple Red Aggro and Green Stompy decks are no longer offered, the start page begins with Mono Red, and the default AI deck is Mono Green (`FT_AI_DECK`)
- A deck with several colours gets one landscape made of a part per colour, instead of one landscape per colour side by side

### Fixed
- A face-down card no longer tells the other players which set the card below comes from (phase 050).
- **Dividing damage among targets** (e.g. *Arc Lightning*, *Death to Our Enemies*): the dialog showed no text. It now says what is divided, with Forge's sentence, e.g. *Assign damage by Arc Lightning*; the same for counters, shields and mana divided this way.
- **No buttons at the start of a game:** when Forge asked for priority before anybody had passed (a game started from a fixed board, or a stop in the first upkeep), the prompt box showed no buttons for anybody and the game could not go on. The gateway now takes who has priority from Forge's priority player instead of a flag Forge sets only after a round of priority.
- **Declaring attackers:** the buttons now say what they do: *Don't attack*, *Attack (2)*, *Attack with everything* and *Take all back* instead of *OK* and *Alpha Strike*; when blocking, *Don't block* and *Block (1)* instead of *OK*. **Pass until end of turn** did nothing visible there; it now ends the turn without an attack (or without a block), and is grey while a click would have no effect (phase 046).
- **Crowded battlefields:** with many lands and other permanents, your back row shrank to the smallest card size, scrolled sideways and ran under the prompt box. A crowded battlefield now gets more rows when its cards would otherwise get very small and more rows make them clearly larger: creatures over up to three rows, other permanents on a row of their own, lands outermost on one or two rows. Tapping lands never changes the number of rows. So 60 permanents a side still fit a 1440 × 900 window.
- **Standard card art** now finds a regular printing for more cards: when the first art of the newest set was itself a special version, the card kept its special art (e.g. *Opt* from a Commander deck). The browser keeps the standard art for a day instead of a year, so such fixes show up (phase 041).
- A question left unanswered until the time limit (`FT_REPLY_TIMEOUT_SECONDS`) no longer stops the game: Forge now gets the first option, or nothing where the question may be skipped, and the game goes on. Before, the game was stuck for good, e.g. after "choose a mode"; conceding with such a question open did not end it either
- A card revealed from a library (e.g. by explore, also the opponent's) is shown as a card with its picture and large preview, not only by name; the same for library cards in a list to choose from or put in order
- Paying by hand with a land or artifact that asks back (e.g. *Starting Town*: "pay 1 life?", *Cavern of Souls*: which colour?) no longer blocks the game; before, no click worked after the answer, not even *Cancel* (phase 032)
- Surveil 2 or more: the question can be answered again; before, it wanted one card more than there was, and the game was stuck. It now starts with no card chosen for the graveyard (phase 032)
- Scry: the dialog lists only the cards you look at, each goes to the top or the bottom of the library; before, it listed the whole library, and the unseen cards' internal numbers gave away its order
- Best of three: after a game, the next game's end could go unreported, so the table did not show the result (rare, depended on timing)
- Choosing cards from your library (e.g. *Sleight of Hand*, or searching for a land): the cards are now shown in the middle of the table and can be clicked; before, the game was stuck
- Conceding while Forge was busy (e.g. right at the start of a game) could stop the game without an end, and in a best of three the next game sometimes never began; a game ended by a concede could also be reported without a winner (rare, depended on timing)

## [0.1.0] - 2026-12-19

First release: play card games with your friends in the browser, using the Forge rules engine.

### Play
- Play against a friend (room with an invite code) or against the Forge AI
- Reconnect after a lost connection or a page reload
- Booster draft and sealed with friends and AI players, including deck building
- Best-of-three matches with sideboarding, and standings for draft and sealed
- 26 Standard sample decks, or paste your own list

### At the table
- Play cards by click or drag and drop; playable cards and legal targets are highlighted
- Arrows for targets, attackers and blockers
- Automatic mana payment, auto-pass and phase stops for fewer clicks
- Card images from Scryfall with a large preview, or text cards
- Backgrounds in your deck's colours
- English and German

### Hosting
- `scripts/host.sh` lets friends join through a Cloudflare tunnel, without a server of your own
- Opponents' hidden cards never reach your browser
