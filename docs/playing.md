# How to play

forge-table shows what the Forge engine offers; Forge decides every rule. If a click does nothing, Forge does not allow it right now.

- [Start a game](#start-a-game) · [The table](#the-table) · [What the colours mean](#what-the-colours-mean) · [Playing cards, attacking, blocking](#playing-cards-attacking-blocking) · [Stops and passing](#stops-and-passing) · [Settings](#settings) · [Draft and sealed](#draft-and-sealed) · [Puzzles](#puzzles)

## Start a game

![The start page: a landscape in the deck's colours, name and deck beside the title, the game mode below, then a tile each for friends, the AI and draft](images/start.webp)

Enter your name and choose a **sample deck** (its plan appears below; *How to play it* opens the key cards and tips), or open **Show and edit the list** and paste your own list: one card per line, like `4 Lightning Bolt`, `4x Lightning Bolt` or `Lightning Bolt`. A trailing `(SET) 123` is ignored, `#` starts a comment, a `Sideboard` line starts the sideboard and a `Commander` line the Commander section (see [Commander](#commander)), a `Signature Spell` line an Oathbreaker deck's signature spell (see [Oathbreaker](#oathbreaker)). The browser remembers your last deck. Under the deck choice, a moment after you stop typing, Forge shows the deck's colours as mana symbols, the formats it is legal in and, under *Why not in the other formats?*, its reason for each of the others (needs a connection to the server). **View cards** shows the cards of the list in the deck field: commander, main deck by card type, sideboard, each card once with its number of copies; hover a card for the large view.

**Forge's decks…** opens the decks that ship with Forge: 505 preconstructed decks from 1995 to 2020 and 184 Commander decks. Search by name, set or description, filter by a format or by colours, click a deck for its description and **Play this deck** puts its list into the deck field; **View cards** shows its cards first. The colour buttons (W, U, B, R, G, C = colourless) show only decks with all the chosen colours, or with **Exactly these colours** only decks with those colours and no others; the colours are Forge's, from the deck list. Each row shows the set and year, the deck's colours and the formats Forge finds it legal in (most older decks are legal only in Modern, Legacy or Vintage; decks under 60 cards in none). In **Constructed** the dialog leaves out the Commander decks, in **Commander** it shows only those, in **Brawl**, **Oathbreaker** and **Tiny Leaders** only decks Forge finds legal there (none so far).

To keep decks, press **Manage decks** (see [My decks and the deck editor](#my-decks-and-the-deck-editor)); saved decks appear at the top of the deck list, for you and for the AI.

- **Play vs AI:** choose the **AI level** (normal, hard, very hard: the AI tries out more plays before it decides, so its turns take longer; AI players in a draft always play at the normal level), then what the AI plays (the default deck, a random sample deck – a new one each game, not named beforehand –, a deck you choose, one of Forge's decks you choose, a random Forge deck legal in the format you pick under **Legal in**, again a new one each game, or a random one of your favourite decks) and press **Play vs AI**. The game starts as soon as the gateway has accepted your deck. The AI is named after a random legendary creature or planeswalker in its deck's colours, e.g. *Krenko (AI)*.
- **Play with a friend:** press **Create room**. The lobby shows a six-character invite code; send it to your friend. Your friend enters it under **Invite code** and presses **Join**. In the lobby each of you can still change the deck: pick one of your decks or a sample deck, or edit the text. The gateway checks it as soon as you stop typing (unknown card names; in Constructed at least 60 cards) and shows the result. Then press **Ready**; the game starts when both are ready.
- **Watch a game:** enter a room's invite code and press **Watch** instead of **Join**. You see the table as both players may see it: the battlefield, graveyards, the game log, but no hand cards and no face-down cards. The players see in the lobby who is watching. **Stop watching** in the header leaves.

To try it alone, open the second player in a second browser tab: each tab keeps its own seat.

### Commander

**Game mode** above the deck switches between **Constructed**, **Commander**, [**Brawl**](#brawl), [**Oathbreaker**](#oathbreaker) and [**Tiny Leaders**](#tiny-leaders); the browser remembers it. A Commander game is one against one (the AI or a friend), or with up to four players (see [More than two players](#more-than-two-players)), with Forge's Commander rules: 40 life, each commander starts in its owner's command zone, can be cast from there (click the **Command zone** pile; Forge adds the commander tax each time) and goes back there if its owner chooses, and commander damage counts. Next to the life total, *Cmdr cast* shows how often a commander was cast from the command zone and *Cmdr damage* the combat damage taken from the opponent's commander; point at it for the name.

A Commander deck has its commander (or two partners) in a section of its own: the main deck, then a line `Commander` and the commander below it. Forge checks the whole deck (deck size, one copy of each card except basic lands, the commander's colours, banned cards); the gateway refuses a deck that fails and names Forge's reason. In Commander only such decks are offered (yours and Forge's Commander decks), and the AI plays a random Commander deck from Forge unless you choose one. A Commander deck cannot be played in Constructed. The room's creator picks the mode; the lobby shows it to your friend.

### More than two players

In **Commander**, **Brawl** and **Oathbreaker**, *Players* on the start page sets the number of seats: 2, 3 or 4 (the browser remembers it). **Play vs AI** fills every other seat with an AI player, each with its own random deck of the mode. In a room with friends, everybody joins with the invite code; the room's creator can fill the seats still free with **Fill free seats with the AI** in the lobby. The game starts once every seat is ready. Starting life is Forge's for the format and player count (Commander 40, Brawl 30 with more than two players, Oathbreaker 20); such a room plays one game. Before the first turn, the winner of Forge's coin toss clicks the player who starts.

At the table your half stays large at the bottom. The opponents sit side by side at the top, in turn order from left to right (the player after you first). One of them is large: the active player, or the one you are attacking, else the one shown before; the others are narrower, with the same zones and a smaller battlefield. **⤢** in an opponent's corner keeps that opponent large until you click it again.

**Attacking:** while you declare attackers, Forge's prompt names the player your creatures attack. Click another opponent (or one of their planeswalkers or battles) to attack them with the creatures you click next, or drag a creature onto the opponent, planeswalker or battle. Arrows show who attacks whom; *Cmdr damage* is counted per opponent's commander.

**Out of the game:** a player who loses (or concedes) while the others play on stays at the table, dimmed and marked *Out of the game*, and keeps seeing what they saw before, never more. *Leave table* (instead of *Concede*) goes back to the start page without changing the game for the others.

### Brawl

**Brawl** works like Commander with Forge's Brawl rules: one against one, 25 life, the commander may also be a planeswalker, the first mulligan is free and commander damage does not count (so *Cmdr damage* never shows; *Cmdr cast* does). A Brawl deck is written like a Commander deck (main deck, then a `Commander` line). Forge checks it: 100 cards with the commander, one copy of each card except basic lands, the commander's colours, and every card must be in Forge's Brawl card pool (the sets Forge lists for its Brawl format; Forge has no 60-card Standard Brawl). **My decks** shows *Brawl* as a legal format for such decks, or Forge's reason under *Why not in the other formats?*. Forge ships no Brawl decks, so its decks dialog is empty in Brawl and the AI plays a deck Forge builds around a random Brawl commander unless you give it one.

### Oathbreaker

**Oathbreaker** with Forge's rules: one against one, 20 life, no commander damage. Your oathbreaker (a planeswalker) and your signature spell (an instant or sorcery) both start in the command zone and carry commander tax. The signature spell can be cast only while your oathbreaker is on the battlefield under your control; after it resolves or is countered it goes back to the command zone. *Cmdr cast* counts both. A deck has 60 cards: 58 cards, then a `Commander` line with the oathbreaker and a `Signature Spell` line with the spell (Forge tells them apart by card type, so the spell under `Commander` works too). Forge checks it: one copy of each card except basic lands, the oathbreaker's colours, Forge's Oathbreaker card pool and banned list. Forge 2.0.16 does not check the signature spell's colours (paper Oathbreaker does). In the deck editor, **→S** moves a card into the *Signature spell* section once the deck has a commander.

### Tiny Leaders

**Tiny Leaders** with Forge's rules: one against one, 25 life, no commander damage. A deck has 50 cards with its commander (a legendary creature or planeswalker), one copy of each card except basic lands, and every card, the commander too, has mana value 3 or less; Forge also has its own Tiny Leaders banned list. It is written like a Commander deck (main deck, then a `Commander` line). The commander goes back to the command zone only from the graveyard or exile (the old Tiny Leaders rule Forge follows), not from hand or library.

For both, **My decks** shows the format for decks Forge finds legal, Forge ships no decks for them, and the AI plays a deck Forge builds around a random commander of the format unless you give it one.

**Lost connection:** the client reconnects by itself and takes its seat back (state, prompt and open questions come back). During a game the seat is kept for `FT_RECONNECT_GRACE_SECONDS` (default 120 s); if the player is not back by then, Forge concedes for them. Reloading the page also keeps the seat.

## The table

![The table with numbered areas, explained below](images/table-overview.webp)

1. **Header:** phase, active player and room code; *Game log*, *Offer draw*, *Concede* and *Settings*
2. **Opponent:** life, name and number of hand cards
3. **The opponent's hand**, face down
4. **The opponent's piles:** graveyard, library, exile (and the command zone, when there is something in it)
5. **Phases:** the opponent's turn above, yours below; click an icon to set a [stop](#stops-and-passing)
6. **Your lands**
7. **Your creatures**
8. **Your other permanents:** artifacts, enchantments, planeswalkers
9. **Stack:** spells and abilities waiting to resolve, the next one on top; the arrow points to the target
10. **You:** life and name; turquoise means you have priority
11. **Your piles**; click graveyard or exile to see the cards
12. **Your hand:** a green glow marks what you can play now
13. **Prompt:** what Forge wants to know, and the buttons to answer or pass

- The table: the opponent's half on top, yours below. While only a few cards are on a battlefield, they lie in a single row and are shown large enough to read: lands left, creatures in the middle, other permanents right. With more cards, creatures stand next to the middle, lands (left) and other permanents (right) behind them. Equal cards share a pile. On a crowded battlefield the creatures take up to three rows, the other permanents a row of their own and the lands, outermost, one or two. Your hand is at the bottom edge; the card you point at is enlarged (*Settings*: by how much). Graveyard, library and exile are small piles (*Settings*: *Graveyard before the library*; off puts the library first); click graveyard or exile to see the cards.
- Emblems (e.g. from a planeswalker's ultimate) lie with your other permanents on the battlefield, with their text; the command zone pile keeps the commander and Forge's other effects.
- Counters on a player other than poison (energy, experience, rad, tickets …) stand beside life, like poison, only while there are some.
- When a player's life total changes, the difference (red *-3*, green *+2*) pops up next to it for a moment.
- The strip in the middle shows the phases of the turn: the opponent's above the line, yours below it. The current phase has a golden frame; the turn number is at the edge. Beside it: *Day* or *Night* once a card has made it day or night, *Storm n* with the number of spells cast this turn (from the first one), and *Extra turn* while one is taken. The header names the phase and the active player.
- The box at the bottom right shows Forge's prompt and its two buttons (e.g. *OK* / *End Turn*). While somebody else has priority it shows only *Waiting …* and *Pass until end of turn*. When your turn begins, or an opponent's spell or ability gives you priority, a short banner says so in the middle of the table; it disappears after a moment or with your next action. A coin flip (by a card, or the toss for who goes first) shows the coin landing on heads or tails for a moment, with who flipped it. Dice a card rolls show the same way, each die with its result and number of sides (Forge does not say who rolled; the game log names the card). A card flipped onto the battlefield (*Chaos Orb*, *Falling Star*) shows how often it turned over and which cards it landed on, as Forge decided.
- While something is on the stack, it appears at the left edge; *Settings* can move it to the right. When only your own spells and abilities are on it, it shows just a small header *Stack (n, all yours)*; click it to open the list (e.g. for *Always pass*).
- Missed what happened? **Game log** in the header opens Forge's log of the game in a corner of the table: spells cast, attacks and blocks, damage, cards dying, turn by turn, newest at the top (*Settings*: *Game log: newest entries at the top*; off puts the newest at the bottom). It shows only what you may know (no names of the opponent's hidden cards). Point at a line about a card to see the card; *Copy* puts the log on the clipboard (e.g. for a bug report). Forge writes the log in English, also with the German interface; the button closes it again, and the browser remembers whether it is open.

## What the colours mean

![A fight with an answer on the stack: green glow, red, blue and orange arrows](images/colours.webp)

Sam (gold border: their turn) attacks with two creatures (red arrows); one is blocked (blue arrow). Sam's Burst Lightning is aimed at the blocker (orange arrow). Alex has priority (turquoise) and could respond with the cards that glow green.

- **Green glow** (pulsing slowly): a card you can play or use right now. While paying mana: the mana sources you can tap; **light green frame** = what *Auto* would tap. While Forge marks cards like this, your other hand cards are dimmed, and the usable ones stick out a little further (*Settings*: *Lift playable hand cards*). With "reduce motion" switched on in the system, the glow does not pulse.
- **Blue frame:** a card, player or stack item Forge accepts a click on now (targets, blockers, cards to discard).
- **Pink frame:** chosen so far (targets picked, the player being attacked).
- **Yellow glow:** the card of the tip you asked for.
- **Name badges:** golden border = whose turn it is; filled in turquoise = who has priority (nobody while a spell resolves).
- **Arrows:** orange = a spell or ability on the stack and its targets; pink = targets picked while casting; red = attacker → defender; blue = blocker → attacker. Attacking and blocking cards carry a badge.
- While paying, the prompt box shows the cost with mana symbols.

## Playing cards, attacking, blocking

- Click cards to play them, attack, block, pick targets or discard; click a player's name badge to target that player. The client sends every click to Forge, which decides what it means.
- **Drag & drop** (mouse): drag a glowing card from your hand onto your battlefield to play it; the card leaves its place (the gap stays) and hangs half transparent under the pointer, where you grabbed it. Drop it on a card or a player's name badge instead to play it with that target: only the cards and players Forge would accept as targets of that card light up and take it (a creature spell takes only your battlefield). If Forge then asks for a target and offers exactly that one, it is picked for you; otherwise Forge's normal prompt appears. A drag that ends elsewhere does nothing.
- **Sort your hand:** drag any of your hand cards onto another hand card: it takes that card's place, the others move up. Cards you cannot play now can be dragged too, but only within your hand. Only you see the order.
- **Attacking:** click the creatures that should attack (click again to take one back). The buttons say what happens: *Don't attack* goes on without an attack; with creatures chosen it becomes *Attack (2)*. *Attack with everything* chooses all that can attack, *Take all back* removes them again.
- **Blocking:** when the opponent attacks, Forge asks for blockers. Drag one of your glowing creatures onto the attacker it should block (it leaves its place like a hand card), or click the attacker and then your creature; a blue arrow shows the block. Click the creature again (while its attacker is selected) to take the block back. *Don't block* goes on without a block; with blocks chosen it becomes *Block (1)* and confirms them. The opponent sees your blocks only once you confirm them.
- When a card can be used in more than one way (play the land or cycle it, one side or the other …), Forge's options open as a small menu right at the card; *Cancel* or Escape closes it when Forge allows that.
- Click a mana symbol in your mana pool to spend floating mana.
- Cards to choose from your library (the top cards, or a search) appear in the middle of the table: click the ones you want. Only you see them.
- Forge's yes/no questions (pay 2 life for an untapped land, play or draw …) appear in the middle of the table and close once you answer. *Play or draw* comes before the opening hands are drawn, as the rules have it, so you choose without seeing your cards.
- **Mulligan:** at the start of a game your opening hand lies large in the middle of the table, together with who goes first and the buttons **Keep** and **Mulligan** (the box closes once you answer); the cards fit the window, so you can read them without hovering. After a mulligan Forge first asks which card(s) go to the bottom of your library: click them in the same view (click again to take one back, **Auto** lets Forge choose), then **OK**, and the question comes again with the smaller hand. Opponents see none of your cards.
- **Scry:** a dialog shows the cards you look at (only you see them). Leave each one on top of the library or put it on the bottom, and change the order with ▲ and ▼. The card marked *drawn first* is your next draw.
- Other questions (choices, numbers, ordering, damage split) open as dialogs. When a card asks for a colour or a basic land type, each option shows its mana symbol beside Forge's name (*Plains* with the white symbol, and so on). With trample, each blocker needs lethal damage before the player can get any; otherwise the dialog stays open and names the creature. For combat damage the dialog shows what is lethal for each creature and starts with Forge's automatic split: lethal damage in order, the rest to the last target. You can change it.
- A dialog with a long list (15 options or more, e.g. "choose a land card name") has a search field: type part of the name, names that start with it come first. Only the first 100 matches are listed; type more to find the rest. A choice stays selected when the search hides it. A list of card names ("name a card", "choose a land card name") shows at first only the cards of the narrowest format your own deck is legal in (Standard, Pioneer, Modern, Legacy or Vintage); untick **Only cards from …** for every name, because other names are allowed too. Each name is listed once.
- **Tip** (box at the bottom right): not sure what to play? Forge's AI shows what it would do now in your place: the card glows yellow and a short text says what to do with it, or to play nothing. Nothing is played for you. It works in your own main phases while the stack is empty, also against friends, and disappears as soon as anything changes. In main phase 1 the AI often waits: ask again in main phase 2. It gives no advice on targets, attacks or blocks. Your opponent gets a short notice that you took a tip, but not which one.
- When Forge can undo your last action (e.g. tapping a land), its second button reads *Undo*; *Concede* (header) asks first.
- **Offer draw** (header): the other player gets a question *Accept draw* / *Keep playing*. If they accept, the game ends without a winner; if not, you get a short notice and can offer again later. The button is grey while your offer waits for an answer. Forge's AI always declines.
- After the game, *New game* leaves the room and returns to the start page.

## Stops and passing

![The phase strip: stops in your two main phases, and in the opponent's declare attackers and end step](images/stops.webp)

- **Stops** (strip in the middle): click a phase to switch its stop on or off. The icons (coloured = on, grey = off) set where Forge stops for you while the stack is empty, for your turn (*You*, lower row) and the opponent's (*Opp.*, upper row). Default: only your own main phases. Forge still stops whenever you have to decide something (attackers, blockers, targets) or something is on the stack. The settings are kept in your browser.
- **Pass until end of turn** (box at the bottom right) lets Forge pass for you until the turn ends; Forge's *Cancel* button stops it early. While you declare attackers or blockers it goes on without an attack or block. It is grey while Forge asks you something else, or once you have chosen attackers or blockers: answer that first.
- **Pass until the stack is empty** (below the stack): Forge passes for you until everything on the stack has resolved. It stops early if an opponent casts a spell or attacks you, or with Forge's *Cancel* button; next time it asks again.
- **Skip this turn** (box at the bottom right): when a card on your battlefield can always be activated (e.g. *Case of the Uneaten Feast*), Forge stops for you at every step. *Skip this turn: <card>* ignores that card until the turn ends: when only skipped cards could do something, priority is passed for you, also when *Auto-pass when I can't respond* and *End my main phase …* are off. As with those, your main phase ends only once you have seen your draw (main phase 1: after you clicked a card in it). The skipped cards are listed below; click one to stop for it again.
- **Always pass** (on an ability on the stack): Forge passes for you whenever this ability of this card is on top of the stack, until the game ends – handy for triggers that come up every turn. *Settings* lists the chosen ones during the game; *Ask again* takes one back. Choices of your own abilities (targets, "you may") are still asked.

## Settings

- **Settings** (header) opens a popup with four pages. The browser remembers the settings; nothing is passed automatically while the popup is open.
  - *Game*: paying mana, passing, ending your main phase and ordering triggers (see below); during a game also the abilities you always pass on
  - *Cards*: *Card images*, *Standard card art*, *Keyword icons*, *Card back*, *Enlarge hand cards*, *Lift playable hand cards*, *Card ratings in draft and sealed* (see [Draft and sealed](#draft-and-sealed))
  - *Table*: *Background motif*, *Background style*, *Background brightness*, the edge for the *Stack*, *Graveyard before the library*, *Game log: newest entries at the top*
  - *Sound & language*: *Sounds* with their volume, the language
- **Auto mana usage** (settings, on by default): Forge chooses the lands for your spells and abilities and pays at once. Switch it off to choose yourself; *Auto* then still pays with one click. Optional costs (echo, "unless you pay" …) and Phyrexian mana are always asked. If Forge tapped the wrong land, use *Undo* while it is offered.
- **Auto-pass when I can't respond** (settings, on by default): when something is on the stack and Forge finds nothing you could cast or activate, it resolves after one second without asking. Click anything during that second to stop it; after *Undo* it waits for you. The opponent can tell from the timing that you had no response – switch it off to hide that.
- **End my main phase when I can't play anything else** (settings, on by default): when the stack is empty and Forge finds nothing more you could play or activate, your main phase ends after one second, even with a stop set there. Main phase 1 ends only after you clicked a card in it (so you always see your draw first), main phase 2 once you have done anything since your upkeep, such as ending main phase 1. Forge still asks for attackers. Same rules as above: anything you do stops it, and after *Undo* it waits for you.
- **Order simultaneous triggers myself** (settings, on by default): when several of your abilities trigger at the same time, Forge asks in which order they go on the stack. Off: they go on the stack in the order Forge lists them, without asking. Other order questions (cards on top of your library, damage order) are still asked.
- **Sounds** (settings, on by default at 30 % volume): short sounds when your turn begins (and a soft one when it passes to the opponent), for draws, damage, countered spells and the end of a game. When Forge waits for you – a question, blockers to declare, an opponent's spell you can respond to – a double ping sounds if the tab is in the background or you have not clicked or typed for a few seconds; the tab title then also shows *Your turn* or *You have priority* until you look at the tab. Browsers play sound only after your first click in the tab. The slider sets the volume; switch *Sounds* off for silence.

### Card images

- Cards show their real image (from Scryfall, fetched and cached by the gateway); until an image has loaded, or when there is none, the card is shown as text. Hidden and face-down cards show one of forge-table's own card backs (see *Card back* below).
- **Card back** in the settings chooses the back of your hidden cards from six designs: *Classic*, *Woodblock*, *Star chart*, *Manuscript*, *Five colours* or *Single colour*. It works like a sleeve: everybody at the table sees your hidden cards (hand, library, face-down cards) with your back, and the opponent's with theirs. You can change it during a game.
- Cards shown as text carry the **set code** at the right of the type line, on a label in the colour of the printing's rarity, as on printed set symbols: common black, uncommon silver, rare gold, mythic orange-red, special purple; basic lands and tokens grey. Hover it for the rarity's name; narrow cards (pool stacks) show only a dot in that colour. Face-down cards show none.
- Hover over a card (or focus it with the keyboard) to see it large; cards without an action of their own (e.g. in a dialog) also open the preview on click.
- **Right-click a card** (or press the context menu key on it, or press and hold on a touch screen where the browser supports it) to open it large until you close it (Escape, *Close* or a click beside it): the image, beside it the card's name, cost, type, rules text and printed power/toughness as text you can select and copy, and the keyword explanations. Useful for old wordings and small print. If the card gained or lost abilities in the game (e.g. flying from *Levitation*, or none left after *Turn to Frog*), the overlay shows its text as it is now, with a switch *Now* / *Printed* to the printed text; otherwise the two are the same and there is no switch. Hidden cards open nothing. At the table the browser's own right-click menu is switched off; text fields keep it.
- **Double-faced cards** (transforming, modal and meld cards) show their other face beside the preview, a little smaller, and below the first face in the right-click overlay; a transformed card shows its front there. A small round symbol with two arrows on a card at the table means it has a second face. Split, adventure and flip cards have both halves on the one image. Your **own face-down cards** (morph, manifest, foretold, …) show you the real card beside the preview; the opponent sees only the card back.
- At the table, the preview lists the card's keywords beside it, each with Forge's short explanation in English, including keywords it gained during the game (e.g. trample from an aura). Ability words such as *Landfall* or *Threshold* follow, explained in your language: they have no rules meaning of their own and only name what the ability reacts to.
- **Card images** in the settings switches images off and back on; the browser remembers the choice. The gateway can switch them off for everybody with `FT_IMAGES_ENABLED=false`.
- **Standard card art** in the settings shows every card in a regular printing instead of a Secret Lair, promo, showcase or borderless version: the newest released printing from a core, expansion or reprint set, as Forge picks it. Only the picture changes, the card stays the same, and the other player keeps their own choice. Basic lands and tokens keep their art. Forge counts Universes Beyond sets (*Final Fantasy*, *Spider-Man*, *Star Trek* …) as ordinary expansions, so their printings count as regular too. Off by default.
- **Keyword icons** in the settings: cards show small icons for keyword abilities such as Flying, Trample or Deathtouch, as Forge lists them (granted abilities too; Ward with its cost). From four on, the rest are summed up as *+N*; hovering an icon names the ability, and the large view and the right-click overlay list them all, each with its icon. Choose *Medallions, bottom left* (default), *Strip across the picture*, *Chips, bottom left* or *Off*.

### Backgrounds

![Four backgrounds for the same table: pixel art, old map, illuminated manuscript, mana symbol pattern](images/backgrounds.webp)

- Each half of the table shows its player's own choice of background (below), in their deck colours; a player who chose none is drawn with your choice. With *Off* you switch both halves off for yourself.
- The landscape is drawn in the deck colours: plains, island, swamp, mountain or forest. Several colours share one landscape: sun and fields, mountains, a lake, firs and dead trees.
- The opponent's half starts neutral and shows a colour only after you have seen a card of that colour from them (or a land that makes it).
- **Background motif** in the settings chooses what is drawn: the *Landscape*, *Large mana symbols* (one sign per colour) or a *Mana symbol pattern* (small signs of all colours mixed).
- **Background style** chooses how it is drawn, with a small picture of each style (during a game in your deck's colours). Every motif comes in every style; the browser remembers both choices:
  - *Plain*, *Woodblock print* (Japanese style), *Pixel art*, *Stained glass* or *Paper cut* (stacked layers of paper)
  - *Old map*: as a landscape seen from above, with a region per colour
  - *Star chart*: a dark night sky with a nebula and a constellation per colour
  - *Illuminated manuscript*: a page of a medieval book, its frame of vines and gold in the deck colours
  - *Off*
- **Background brightness** makes the picture darker or brighter; 50% is normal.

## My decks and the deck editor

**Manage decks** on the start page lists the decks saved in this browser. **New deck** starts an empty one, **Import text list** saves a pasted list, **Copy a sample deck…** opens the sample decks with a short guide on how to play each, their colours, legal formats and the reasons for the others, filterable by format and colour, and copies the one you pick, **Copy one of Forge's decks…** from one of Forge's decks. Each deck can be looked at (**View cards**, also in the sample deck list), edited, duplicated, copied as text (to move it to another browser or send it to a friend) and deleted. Decks are stored only in this browser; clearing the site data deletes them.

In the deck guides, Forge's deck descriptions and your notes, card names are underlined: hover one (or tap it) to see the card. In your notes the deck's card names are found by themselves; for a short or other form write the card's full name after a `|` in double brackets, e.g. `[[Felothar|Felothar the Steadfast]]`.

The star in front of a deck marks it as a favourite, in **My decks**, in the sample deck list and in Forge's decks. Favourites come first in these lists and in a group of their own in the deck lists on the start page. **The AI plays: a random favourite** draws one of your favourites that fits the game mode, a new one for every game.

Each deck shows the formats Forge finds it legal in, with the same checks as the editor (deck size, copies, sideboard, banned cards and the format's sets). The format set in the editor is highlighted, or struck through if the deck is not legal there. **Format** above the list shows only the decks legal in one format. Each deck also shows its colours. The colour buttons (W, U, B, R, G, C = colourless) show only decks with all the chosen colours, or with **Exactly these colours** only decks with those colours and no others; the colours are Forge's, from the cards in the main deck. *Why not in the other formats?* below the chips gives Forge's reason for every other format: the cards that are banned, restricted or not in the format's sets, cards Forge does not know, or a problem that fails every format such as too few cards. The editor shows the same line for the list you are editing. The formats, the colours, the reasons and both filters need a connection to the server.

The editor saves every change at once:

- **Name** and **Format**: Forge checks the deck for the format while you edit and shows the result above the cards: *Legal in Modern*, or Forge's reasons (too few cards, more than four copies, banned or not in the format's sets) and card names Forge does not know. Without a format Forge only checks the card names.
- **Notes:** your own text about the deck, e.g. how to play it. It is saved with the deck and shows under *Notes* in the deck list and on the start page when the deck is chosen. **Copy as text** copies only the cards.
- **Card search:** type at least two letters of a name, type (`goblin`, `equipment`) or rules text (`draw a card`), in English. The colour buttons limit the results to cards of those colours (C = colourless); **Only cards legal in the format** hides the rest. Click a card or **+ Deck** to add it to the main deck, **+ SB** for the sideboard. Hovering a card shows the large preview.
- **List:** counts per card with **−**, **+** and **→SB** / **→MD** to move one copy between main deck and sideboard; **→C** puts a card into the Commander section (a deck with a card there is a deck with a commander) and, once there is a commander, **→S** puts a card into the *Signature spell* section (Oathbreaker). **Text:** the deck as a text list to edit directly (comments are kept until you change the list with the buttons).

## Draft and sealed

A booster draft for up to 8 seats: people and Forge AI drafters open packs of one set, pick a card, pass the rest, and play the decks they built. **Sealed** works the same way without the picking: everyone opens six boosters of the set and builds a deck from them.

1. One player presses **Open a draft** on the start page and becomes the **host**. The lobby shows the draft's six-character code; friends enter it under **Draft code** and press **Join draft**.
2. The host picks the **format** (booster draft or sealed; **Open a sealed event** on the start page starts with sealed), the **matches** (best of three, the default, or a single game), the **sets**, the number of **seats** (2–8) and the **seed** (or **New random seed**), then **Start draft**. **Sets:** *One set* for every pack, *A set per pack* (choose the set of pack 1, 2 and 3; in each round everyone opens the same set), or *Random sets*: three different sets drawn from the seed, shown in the lobby before the start; **Draw new sets** draws again. In sealed with several sets everyone opens two boosters of each set. Seats nobody took become AI players. In sealed the pod goes straight to step 4.
3. Pick by clicking a card (the pack is sorted by rarity, rarest first). The packs move on when *everyone* has picked (the bar above the pack shows who is still picking); after each pack the direction changes (left, right, left), as in Forge. AI drafters pick at once.
4. After the last pick: **Build your deck**. Click cards to move them between deck and sideboard, add basic lands (**Suggest lands** lets Forge fill them in, matching the mana costs of your cards; you can still change the numbers), **Use this deck** (Forge checks it: at least 40 cards). Then choose an opponent: an AI drafter starts a match at once with its Forge-built deck; with a friend the match starts when you both chose each other (**Play** / **Accept**). After the match, **Back to the draft** for the next one.
5. **Best of three:** after each game the result shows the match score. **Next game** starts the next game once both players pressed it; first you can change your deck: click cards to move them between deck and sideboard, which also holds 10 of each basic land (**Play with this deck**; Forge checks the deck and asks again if it does not fit). Who plays first in the next game is Forge's question to the loser. **Concede** gives up only the current game; **Leave match** (or leaving the room, or not coming back in time after losing the connection) gives up the whole match. Every match starts with the deck you built, not the one you sideboarded to.
6. **Standings:** the deck builder lists the finished matches and a table with matches and games won and lost, best first.

**Card ratings:** *Settings → Cards → Card ratings in draft and sealed* (off by default, so nobody is steered by numbers unless they want to) shows Forge's pick score on the cards in the pack, the pool, the deck builder and the draft replay: a number from 0 to 100, higher means Forge's draft AI picks the card earlier. Basic lands and cards Forge has no ranking for (often in cubes) show none. While the ratings are on, **Sort: Colour / Score** above the pack and the deck builder orders the cards by colour (as before) or by score, highest first. The three cards Forge's draft AI would take from the pack in your place carry round medals **1**, **2** and **3** (Forge's pick tip). Unlike the score, the tip counts your earlier picks and the colours Forge would settle on after them, so it changes from pick to pick. Read the number with care: it comes from Forge's pick list for the card's set, so it is relative to that set (an 80 in one set is not an 80 in another), and it only says how early a card tends to be picked, not whether it fits your deck or your colours.

**Lost connection:** the draft keeps your seat and picks; the page takes it back by itself (also after a reload). Until you are back, the draft waits for your pick – or the host presses **Let the AI pick**, and Forge's AI picks for you until you return. **Leave draft** hands your seat to the AI for good. An optional pick timer (`FT_DRAFT_PICK_TIMER_SECONDS`, off by default) lets the AI pick for anybody who takes too long.

**Watch a draft again:** after the last pick, **Download pick log** saves the draft as a JSON file. Later, open it under **Replay a draft** on the start page: Forge plays the draft again from it, and you step through it pick by pick (**Previous** / **Next**, the slider, or the arrow keys). Choose a seat to see the pack in front of it, with its pick marked; the bar of seats shows what everyone took in this step, and below the pack is the seat's pool so far. A draft still running on the same gateway with the same seed cannot be replayed until its last pick, so nobody can look into the packs of a running draft. If the gateway runs another Forge version than the draft did, a warning names the first pick that comes out differently.

Every draft can also be repeated from its seed: see [Replay a draft](development.md#replay-a-draft).

## Puzzles

Forge comes with 375 puzzles: a fixed board against Forge's AI and a goal, most often "win this turn". On the start page, **Choose a puzzle …** opens the list. Search by name or description, filter by difficulty (Forge's *Common* to *Mythic*), and tick **Hide solved** to see only puzzles you have not won yet in this browser. Click a puzzle to read its description, then **Start puzzle**: the game starts at once, no deck needed.

At the table the header shows the goal and the turn by which you must reach it (hover it for the description). Forge's **Puzzle Goal** card in your command zone has the full text; Forge checks the goal and makes you lose when the turn limit runs out. After the game, **Try again** starts the same puzzle once more.
