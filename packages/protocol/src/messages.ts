/**
 * Wire protocol between the gateway (Java) and browser clients.
 * Java counterpart: package forgetable.gateway.protocol. Keep both in sync;
 * ProtocolContractTest (Java) and fixtures.test.ts check it.
 *
 * Conventions: every field is present; "no value" is `null` (never omitted).
 */

// ---------------------------------------------------------------- shared

/** Reference to a card, player or stack item by Forge's trackable id. */
export interface EntityRef {
  readonly kind: "card" | "player" | "stack";
  readonly id: number;
}

export const ZONES = ["battlefield", "hand", "graveyard", "exile", "command", "library", "stack", "other"] as const;
export type Zone = (typeof ZONES)[number];

/** Forge's turn steps (PhaseType names), in turn order. GameState.phase is one of these. */
export const PHASES = [
  "UNTAP",
  "UPKEEP",
  "DRAW",
  "MAIN1",
  "COMBAT_BEGIN",
  "COMBAT_DECLARE_ATTACKERS",
  "COMBAT_DECLARE_BLOCKERS",
  "COMBAT_FIRST_STRIKE_DAMAGE",
  "COMBAT_DAMAGE",
  "COMBAT_END",
  "MAIN2",
  "END_OF_TURN",
  "CLEANUP",
] as const;
export type Phase = (typeof PHASES)[number];

export const MANA_COLORS = ["W", "U", "B", "R", "G", "C"] as const;
export type ManaColor = (typeof MANA_COLORS)[number];

/** What a boardLimit message counts: permanents of one player, or counters of one kind on one card. */
export type BoardLimitKind = "permanents" | "counters";

// ---------------------------------------------------------------- game state

/**
 * One card as this player may see it. If `hidden` is true, only id, zone, owner,
 * controller, tapped and faceDown are filled; all other fields are null.
 */
export interface CardState {
  /**
   * Names this card in every message to and from this player. It may change when the card moves or is turned over: a
   * card you may not identify has a number that says nothing about it (phase 087).
   */
  readonly id: number;
  readonly hidden: boolean;
  readonly zone: Zone;
  readonly ownerId: number | null;
  readonly controllerId: number | null;
  readonly name: string | null;
  readonly manaCost: string | null;
  readonly typeLine: string | null;
  readonly text: string | null;
  readonly power: number | null;
  readonly toughness: number | null;
  readonly loyalty: string | null;
  readonly setCode: string | null;
  /**
   * Opaque id of this card face's image, served by the gateway at /img/<imageKey> (phase 009).
   * Null when the card is hidden or face down, when the gateway has no image for it, or when
   * images are switched off (FT_IMAGES_ENABLED=false): the client then shows text or the card back.
   */
  readonly imageKey: string | null;
  readonly tapped: boolean;
  readonly faceDown: boolean;
  readonly sick: boolean;
  readonly token: boolean;
  readonly damage: number;
  readonly attachedToId: number | null;
  /** Forge's display name ("+1/+1", "Charge", "Flying") → how many. */
  readonly counters: Readonly<Record<string, number>>;
  /** Current keywords of the shown face, including granted ones (phase 025); empty when hidden. */
  readonly keywords: readonly KeywordState[];
  /** An emblem in the command zone (phase 046); false when hidden. The client shows emblems on the battlefield. */
  readonly emblem: boolean;
  /**
   * The card's other face as this player may see it (phase 054): the back of a double-faced card (transforming,
   * meld or modal; its front while transformed), or the real card behind your own face-down card. Null otherwise,
   * also for split, adventure and flip cards, whose halves are on the one printed card.
   */
  readonly otherFace: CardFace | null;
  /**
   * Forge's text of the shown face as it is now (phase 056): includes abilities the card gained or lost during the
   * game, unlike `text` (the printed Oracle text). Null when hidden or when Forge has no text. Forge formats it
   * itself, so it can differ from `text` in layout even when nothing changed.
   */
  readonly currentText: string | null;
  /**
   * Forge's short rarity of the printing (phase 060), as DraftCard.rarity: L (basic land), C, U, R, M, S, T (token),
   * ?. Null when hidden or face down, like setCode.
   */
  readonly rarity: string | null;
  /**
   * The frame of the shown face as on a printed card of today, from Forge's colours: one of W U B R G, M (gold: a
   * multicoloured card), two or three of W U B R G in Forge's order for a hybrid card (a split frame), L for a
   * colourless land that makes no coloured mana (else the colours of its mana, like a hybrid card; three or more: M),
   * C for another colourless card. Null when hidden. For display only.
   */
  readonly frameColors: string | null;
  /**
   * "split" or "adventure" when the printed card has two halves (as Forge's own card renderer tells them apart),
   * else null; also null when hidden or face down.
   */
  readonly layout: "split" | "adventure" | null;
  /** The halves as printed (split: left, right; adventure: the card itself, then its adventure); empty otherwise. */
  readonly parts: readonly CardFace[];
  /**
   * The cards this card has exiled that are still in exile (phase 068), as Forge's own card detail lists them, e.g.
   * the card under a Banisher Priest. Only ids: the cards come with their exile zone (a face-down one hidden).
   * Empty when hidden.
   */
  readonly exiledCardIds: readonly number[];
}

/** One face of a card (phase 054), filled like the matching fields of CardState. */
export interface CardFace {
  readonly name: string | null;
  readonly manaCost: string | null;
  readonly typeLine: string | null;
  readonly text: string | null;
  readonly power: number | null;
  readonly toughness: number | null;
  readonly loyalty: string | null;
  readonly imageKey: string | null;
  readonly keywords: readonly KeywordState[];
  /** As CardState.frameColors, for this face or half. */
  readonly frameColors: string | null;
}

/** A keyword ability as Forge names and explains it (phase 025). Forge's English texts, not translated. */
export interface KeywordState {
  /** With costs and amounts filled in, e.g. "Ward {2}". */
  readonly title: string;
  /** Forge's reminder text; empty when Forge has none. */
  readonly reminder: string;
}

export interface PlayerState {
  readonly id: number;
  readonly name: string;
  readonly life: number;
  readonly poison: number;
  readonly handSize: number;
  readonly librarySize: number;
  /** Own hand: all cards. Others: only cards Forge lets this player see. */
  readonly hand: readonly CardState[];
  readonly battlefield: readonly CardState[];
  readonly graveyard: readonly CardState[];
  readonly exile: readonly CardState[];
  readonly command: readonly CardState[];
  readonly manaPool: Readonly<Record<ManaColor, number>>;
  /** Whether this player has priority (Forge's PlayerView); nobody has it while a spell resolves or during the mulligan. */
  readonly hasPriority: boolean;
  /**
   * Deck colours as letters in WUBRG order, for the table background only. You: your whole deck ("" = colourless).
   * Others: only the colours of their cards this player has been able to see so far ("" = none yet).
   */
  readonly colors: string;
  /** This player's commanders (phase 039; empty outside Commander), from Forge's PlayerView. */
  readonly commanders: readonly CommanderState[];
  /** Combat damage this player has taken from each opponent's commander (phase 039), only commanders with some. */
  readonly commanderDamage: readonly CommanderDamage[];
  /** The player's counters other than poison (phase 054), Forge's name ("Energy", "Experience", "Rad") → how many; only above 0. */
  readonly counters: Readonly<Record<string, number>>;
  /**
   * The player has lost and is out of the game (phase 050, Forge's PlayerView.getHasLost). With more than two players
   * the game goes on for the others; the player stays in the list, Forge has removed their cards from the game.
   */
  readonly out: boolean;
}

/** A commander as Forge's PlayerView tracks it; its name is public from the start of the game. */
export interface CommanderState {
  readonly name: string;
  /** Times cast from the command zone (Forge's commander tax counter). */
  readonly casts: number;
}

export interface CommanderDamage {
  /** Name of the commander that dealt the damage, and the id of the player it belongs to. */
  readonly commander: string;
  readonly ownerId: number;
  readonly damage: number;
}

export interface StackItemState {
  readonly id: number;
  readonly text: string;
  readonly sourceCardId: number | null;
  /** Image of the source card, same rules as CardState.imageKey (null if hidden or face down). */
  readonly imageKey: string | null;
  readonly controllerId: number | null;
  /** Cards, players and stack items this spell or ability targets (Forge's StackItemView). */
  readonly targets: readonly EntityRef[];
  /** Whether Forge passes for this ability by itself (startAutoYield); null = not possible, e.g. a spell. */
  readonly autoYield: boolean | null;
}

/** An ability Forge passes for by itself (phase 018), or whose "you may" question it answers (phase 076). */
export interface AutoYieldState {
  readonly id: number;
  /** The ability as it was on the stack. */
  readonly text: string;
  /** pass: Forge passes priority for it; yes / no: its answer to the question. */
  readonly answer: "pass" | "yes" | "no";
}

/** Forge passes for you until this phase of this player's turn (phase 076). */
export interface PassUntilState {
  readonly playerId: number;
  readonly phase: Phase;
}

/** One attacking creature, from Forge's CombatView. */
export interface AttackerState {
  readonly attackerId: number;
  /** The player, planeswalker or battle it attacks; null if Forge reports none. */
  readonly defender: EntityRef | null;
  /** Creatures blocking it (empty = unblocked or not yet declared). */
  readonly blockerIds: readonly number[];
}

export interface CombatState {
  readonly attackers: readonly AttackerState[];
}

export interface GameState {
  readonly youId: number | null;
  readonly turn: number;
  /** Forge's PhaseType name, e.g. "MAIN1", "COMBAT_DECLARE_ATTACKERS". */
  readonly phase: string | null;
  readonly activePlayerId: number | null;
  readonly players: readonly PlayerState[];
  readonly stack: readonly StackItemState[];
  /** Current combat; null outside combat. */
  readonly combat: CombatState | null;
  /** Your own auto-yields in this game, in the order you chose them. */
  readonly autoYields: readonly AutoYieldState[];
  /** Set while Forge passes for you because of passUntil; otherwise null. */
  readonly passUntil: PassUntilState | null;
  readonly gameOver: boolean;
  /** Forge's day/night (phase 054); null until a card makes it day or night. */
  readonly dayTime: "day" | "night" | null;
  /** Spells cast this turn so far, Forge's storm count (phase 054). */
  readonly stormCount: number;
  /** The active player is taking an extra turn (phase 054). */
  readonly extraTurn: boolean;
}

// ---------------------------------------------------------------- requests (server asks, client replies)

/** One die (phase 056): how many sides and what it showed. */
export interface DieRoll {
  readonly sides: number;
  readonly result: number;
}

export interface ChoiceOption {
  /** Display text; null for a card this player may not see. */
  readonly label: string | null;
  readonly ref: EntityRef | null;
  /**
   * The mana symbol of an option that is a colour or a basic land type (phase 056), from Forge's own types
   * (MagicColor.Color), not from the label; null for every other option. Display only.
   */
  readonly mana: ManaColor | null;
}

/** Yes/no question. Reply: `{ kind: "confirm" }`. */
export interface ConfirmRequest {
  readonly kind: "confirm";
  readonly title: string | null;
  readonly text: string;
  readonly cardIds: readonly number[];
  readonly yesLabel: string | null;
  readonly noLabel: string | null;
  readonly defaultYes: boolean;
}

/**
 * For a list of card names ("choose a land card name"): the narrowest format the player's own deck is legal in
 * (Standard, Pioneer, Modern, Legacy or Vintage) and the indices of the options Forge counts as part of it. A filter
 * for the eye; every option stays allowed.
 */
export interface CardNameFormat {
  readonly name: string;
  readonly inFormat: readonly number[];
}

/** Pick between `min` and `max` options. Reply: `{ kind: "indices" }`. */
export interface ChooseRequest {
  readonly kind: "choose";
  readonly title: string | null;
  readonly text: string;
  readonly min: number;
  readonly max: number;
  readonly options: readonly ChoiceOption[];
  /**
   * The card this choice is about, when Forge asks which of its abilities to play (MDFC side, adventure,
   * cycling, …); the client may show the options next to that card. Null for every other choice and
   * whenever the player may not see the card.
   */
  readonly sourceId: number | null;
  /**
   * The cards of options that are not in the state, because Forge shows them to this player only for this choice
   * (e.g. a card revealed from a library for explore), and the card on the stack whose modes or abilities are the
   * options (ref = that card), so its text can be shown with them. Usually empty.
   */
  readonly shownCards: readonly CardState[];
  /** For a list of card names: which of them belong to the format of the player's deck; null for other choices. */
  readonly format: CardNameFormat | null;
  /**
   * The indices of the options the player cannot play now, when Forge asks which ability of a card to play
   * (sourceId): Forge's own test behind its "playable" highlight (cost affordable, targets there). The client
   * greys them out. Empty for every other choice.
   */
  readonly unplayable: readonly number[];
}

/** Free text or number. Reply: `{ kind: "text" }` (null = cancel). */
export interface InputRequest {
  readonly kind: "input";
  readonly title: string | null;
  readonly text: string;
  readonly initial: string | null;
  readonly numeric: boolean;
  readonly suggestions: readonly string[];
}

/** Put items in order (first = top). Reply: `{ kind: "indices" }` with the chosen order. */
export interface OrderRequest {
  readonly kind: "order";
  readonly title: string | null;
  readonly text: string;
  readonly min: number;
  readonly max: number;
  readonly items: readonly ChoiceOption[];
  /** The cards of items that are not in the state but shown to this player for this choice, as in `choose`. */
  readonly shownCards: readonly CardState[];
  /**
   * The order in which this player's abilities that triggered at the same time go on the stack (Forge's
   * orderSimultaneousSa, phase 046). With the setting "Order simultaneous triggers" off, the client answers it
   * by itself with Forge's order as given.
   */
  readonly simultaneousAbilities: boolean;
}

/**
 * Put cards back on the top or the bottom of the library (scry, phase 026). `cards` = only the cards the player
 * looks at, in library order (first = the next draw). `toTop` / `toBottom`: the places Forge allows, at least one.
 * Reply: `{ kind: "arrangement" }` with every card in exactly one of the two places.
 */
export interface ArrangeRequest {
  readonly kind: "arrange";
  readonly title: string | null;
  readonly text: string;
  readonly cards: readonly CardState[];
  readonly toTop: boolean;
  readonly toBottom: boolean;
}

/** Split `total` among targets (e.g. combat damage). Reply: `{ kind: "amounts" }`, one number per target. */
export interface DistributeRequest {
  readonly kind: "distribute";
  readonly title: string | null;
  readonly text: string;
  readonly sourceId: number | null;
  readonly total: number;
  /** The smallest amount Forge accepts for each target (phase 066): 1 when dividing among targets, else mostly 0. */
  readonly least: number;
  readonly maySkip: boolean;
  readonly targets: readonly ChoiceOption[];
  /** Combat damage (phase 017): what kills each target, null for the defending player. null = no combat damage. */
  readonly lethal: readonly (number | null)[] | null;
  /** Combat damage: a split Forge accepts, to start from; one number per target. */
  readonly suggested: readonly number[] | null;
}

/**
 * Between the games of a match (phase 012): Forge asks for the main deck of the next game. Reply:
 * `{ kind: "indices" }` = the new main deck as indices into `main` followed by `sideboard` (index `main.length + i`
 * = sideboard card i). Forge checks the deck and asks again with an error notice if it does not fit.
 */
export interface SideboardRequest {
  readonly kind: "sideboard";
  readonly title: string | null;
  readonly text: string;
  readonly main: readonly DraftCard[];
  readonly sideboard: readonly DraftCard[];
}

export type RequestPayload =
  ConfirmRequest | ChooseRequest | InputRequest | OrderRequest | ArrangeRequest | DistributeRequest | SideboardRequest;
export const REQUEST_KINDS = ["confirm", "choose", "input", "order", "arrange", "distribute", "sideboard"] as const;

export type ReplyValue =
  | { readonly kind: "confirm"; readonly yes: boolean }
  | { readonly kind: "indices"; readonly indices: readonly number[] }
  | { readonly kind: "text"; readonly text: string | null }
  /** Indices into `cards`, in library order: `top[0]` is drawn first, the last of `bottom` is the very last card. */
  | { readonly kind: "arrangement"; readonly top: readonly number[]; readonly bottom: readonly number[] }
  /** `amounts: null` = skip (only if the request allows it). */
  | { readonly kind: "amounts"; readonly amounts: readonly number[] | null };
export const REPLY_KINDS = ["confirm", "indices", "text", "arrangement", "amounts"] as const;

// ---------------------------------------------------------------- rooms

/** Who sits on a seat: a browser player or the Forge AI. */
export type SeatKind = "human" | "ai";

/** lobby = waiting for decks/ready, playing = Forge runs the game, finished = game over. */
export type RoomPhase = "lobby" | "playing" | "finished";

/**
 * Forge's game type of a room: constructed decks, or decks with a Commander section for Commander (phase 039),
 * Brawl (phase 040), Oathbreaker or Tiny Leaders (phase 043). In Momir Basic and MoJhoSto (phase 073) Forge builds
 * every player's deck; the gateway ignores a setDeck there and answers with the deck Forge built.
 */
export type GameMode =
  "constructed" | "commander" | "brawl" | "oathbreaker" | "tinyLeaders" | "momirBasic" | "moJhoSto";

export interface SeatState {
  /** 0 = room creator (the host), then 1 to 3 in turn of joining (phase 050: up to four seats). */
  readonly seat: number;
  readonly kind: SeatKind;
  /** null = seat still free. */
  readonly name: string | null;
  readonly ready: boolean;
  /** false while the player's browser is disconnected (always true for the AI). */
  readonly connected: boolean;
  /** true once a deck was accepted for this seat. */
  readonly deckOk: boolean;
  /**
   * The design of this player's card backs (phase 045), shown on their hidden cards to everyone like sleeves; null =
   * none chosen (always for the AI). The client draws an id it does not know as its default back.
   */
  readonly cardBack: string | null;
  /**
   * This player's table background (phase 047), drawn on their half for everyone; null = none chosen (always for
   * the AI). Ids as the client's settings name them; the client draws an id it does not know as its default.
   */
  readonly background: SeatBackground | null;
  /**
   * The lowest Commander bracket (1 to 4) Forge finds fitting for this player's deck (phase 075), shown to everyone in
   * the room; null outside Commander and without a deck.
   */
  readonly bracket: number | null;
}

/** A table background: drawing style and motif (phase 047). */
export interface SeatBackground {
  readonly style: string;
  readonly motif: string;
}

/**
 * The possible targets of one hand card's spells (phase 047), from Forge (TargetRestrictions.getAllCandidates for
 * the card's spell abilities and their sub-abilities). Empty = the spells have no targets.
 */
export interface DropTargets {
  readonly cardId: number;
  readonly targets: readonly EntityRef[];
}

// ---------------------------------------------------------------- server -> client

/** One player's answer to a draw offer (phase 048). */
export interface DrawVote {
  readonly playerId: number;
  readonly vote: "pending" | "accepted" | "declined";
}

/** The deck suggestions are asked for: names of its commanders, and of its other cards, which are not suggested again. */
export interface SuggestFor {
  readonly commanders: readonly string[];
  readonly inDeck: readonly string[];
}

/**
 * commanders = the deck's commanders Forge has data for; withoutData = those it has none for. With no name in
 * commanders the cards are the ones often played in the colours of withoutData. sources (phase 083) = addresses of the
 * edhrec.com pages the data comes from; empty = all of it is Forge's.
 */
export interface SuggestedFor {
  readonly commanders: readonly string[];
  readonly withoutData: readonly string[];
  readonly sources: readonly string[];
}

export type ServerMessage =
  /**
   * First message on every connection. scenario (phase 059): the test scenario every game of this gateway starts from
   * (FT_START_STATE), null on a normal gateway; send startScenario to play it at once. scenarios (phase 066): true when
   * the gateway offers a list of test scenarios to choose from (FT_SCENARIO_DIR, getScenarios), false when hosting.
   */
  | {
      readonly type: "welcome";
      readonly protocolVersion: number;
      readonly scenario: ScenarioInfo | null;
      readonly scenarios: boolean;
    }
  | { readonly type: "state"; readonly state: GameState }
  | {
      readonly type: "prompt";
      readonly text: string;
      readonly cardId: number | null;
      /** Forge's plain priority prompt: the text only repeats priority, turn, phase and stack from the state. */
      readonly priority: boolean;
      /**
       * The card of `cardId` when it is not in the state but Forge shows it to you with this prompt (phase 046),
       * e.g. the card an explore revealed ("Put Opt in your graveyard?"); otherwise null.
       */
      readonly shownCard: CardState | null;
      /** A "you may" question Forge can answer by itself from now on (action alwaysAnswer, phase 076). */
      readonly canRemember: boolean;
    }
  | {
      readonly type: "buttons";
      readonly okLabel: string | null;
      readonly cancelLabel: string | null;
      readonly okEnabled: boolean;
      readonly cancelEnabled: boolean;
      readonly focusOk: boolean;
      /**
       * OK is Forge's Auto button for the mana of a spell or ability the player is casting or activating.
       * False for costs asked while something resolves (there Cancel = "do not pay") and for Phyrexian mana.
       */
      readonly autoPay: boolean;
      /**
       * OK passes priority while something is on the stack, and Forge found nothing this player could cast or
       * activate in response. With an empty stack only after blockers are declared, where the gateway always stops
       * for combat tricks, unless the player set a stop there.
       */
      readonly autoPass: boolean;
      /**
       * OK passes priority in this player's own main phase with an empty stack, and Forge found nothing this
       * player could play, cast or activate.
       */
      readonly autoEndMain: boolean;
      /**
       * The buttons answer a question of Forge's with two answers (pay 2 life? play first? keep the hand?),
       * OK = yes. The client shows it in the middle of the table. The question is the next `prompt`.
       */
      readonly question: boolean;
      /**
       * The step of the mulligan the buttons answer: "keep" = keep the opening hand? (Keep / Mulligan, `question` is
       * true too), "bottom" = choose the cards that go to the bottom of the library (London mulligan, OK / Auto).
       * null otherwise. The client shows the hand large in the middle of the table; a click on a card stays
       * `selectCard` (Serum Powder, choosing a card for the bottom).
       */
      readonly mulligan: "keep" | "bottom" | null;
      /**
       * Forge asks this player to declare attackers: OK confirms the attackers chosen so far (none = no attack),
       * Cancel attacks with everything, or takes all attackers back once there are some.
       */
      readonly attack: boolean;
      /** Forge asks this player to declare blockers: OK confirms the blocks chosen so far (none = no block). */
      readonly block: boolean;
      /** The player may ask for a tip now (action askTip): own main phase, empty stack, Forge waits for a play. */
      readonly tip: boolean;
    }
  /**
   * What the current prompt accepts and marks, from Forge's setSelection. Replaces the previous selection.
   * cardIds: cards a click is accepted on (pick between min and max). targets: players / stack items a click is
   * accepted on. chosen: what is marked so far. actionableIds: cards with something to do now (while paying mana:
   * usable mana sources). autoTapIds: subset of actionableIds the Auto button would tap.
   * shownCards: the cards of cardIds that are not in the state, because Forge shows them to this player only for
   * this choice (e.g. the top cards of the library). Also the cards Forge reveals to this player right now
   * (showRevealedCards: an opponent's hand card for Peek), which are not in cardIds: only to look at. Usually empty.
   * dropTargets (phase 047): while Forge waits for priority, the possible targets of actionable hand cards, for
   * dropping a dragged card on. A hand card without an entry may be dropped on any card or player (modal spells,
   * or Forge could not tell).
   */
  | {
      readonly type: "selection";
      readonly cardIds: readonly number[];
      readonly min: number;
      readonly max: number;
      readonly targets: readonly EntityRef[];
      readonly chosen: readonly EntityRef[];
      readonly actionableIds: readonly number[];
      readonly autoTapIds: readonly number[];
      readonly shownCards: readonly CardState[];
      readonly dropTargets: readonly DropTargets[];
    }
  | { readonly type: "request"; readonly requestId: number; readonly request: RequestPayload }
  | { readonly type: "requestCancelled"; readonly requestId: number }
  | {
      readonly type: "notice";
      readonly level: "info" | "warning" | "error";
      readonly title: string | null;
      readonly text: string;
    }
  /**
   * Answer to askTip, only to the player who asked: what Forge's AI would do next in their place. cardId/cardName
   * are null for "pass" and "none" (no answer in time); ability = the rules text of what it would play.
   */
  | {
      readonly type: "tip";
      readonly kind: TipKind;
      readonly cardId: number | null;
      readonly cardName: string | null;
      readonly ability: string | null;
    }
  /**
   * A coin flip (Forge's game event GameEventFlipCoin): playerId flipped a coin for a card and it showed heads or
   * tails, or (startingToss) playerId won the toss for who goes first at the start of a match; heads is then
   * always true. Coin flips are public: everyone at the table gets them.
   */
  | {
      readonly type: "coinFlip";
      readonly playerId: number;
      readonly heads: boolean;
      readonly startingToss: boolean;
    }
  /**
   * Dice rolled (phase 056, Forge's game event GameEventRollDie): sides and result of each die rolled at one moment
   * of the game. Forge does not say who rolled. Public: everyone at the table gets it.
   */
  | { readonly type: "diceRoll"; readonly dice: readonly DieRoll[] }
  /**
   * A card flipped onto the battlefield (phase 056; Chaos Orb, Falling Star; Forge's GameEventFlipOntoBattlefield
   * once finished): how often it turned over (0 = not at all, then it has no effect) and the names of the cards it
   * landed on (null for a face-down card). Sent before Forge destroys them, so they may be gone from the state.
   */
  | {
      readonly type: "flipOntoBattlefield";
      readonly cardId: number;
      readonly cardName: string;
      readonly timesFlipped: number;
      readonly hitNames: readonly (string | null)[];
    }
  /** Another player has taken a tip (not which one). */
  | { readonly type: "tipTaken"; readonly playerName: string }
  /**
   * A draw offer (phase 048), from Forge's updateDrawOffer, to every human player of the game: whenever a vote
   * comes in and once more when it is settled. votes = every other player's answer (the offerer agrees by
   * offering); result = null while voting, then "accepted" (the game ends in a draw, gameOver follows) or
   * "declined". Forge's AI always declines at once.
   */
  | {
      readonly type: "drawOffer";
      readonly offererId: number;
      readonly votes: readonly DrawVote[];
      readonly result: "accepted" | "declined" | null;
    }
  /**
   * Forge's game log, filtered for this player (phase 036). entries = the lines since the last gameLog, oldest
   * first; reset = drop the log shown so far first (new game of a match, reconnect, Forge's undo).
   */
  | { readonly type: "gameLog"; readonly reset: boolean; readonly entries: readonly LogEntry[] }
  /**
   * What just happened in the game, for sounds (phase 049): one message per batch of Forge's game events, to every
   * player. Not sent again after a reconnect.
   */
  | { readonly type: "gameEvents"; readonly events: readonly GameEventEntry[] }
  /**
   * The board gets too large for the server, to everyone at the table. kind "permanents": a player has very many
   * permanents (FT_MAX_PERMANENTS); reached = false is a warning, once per game, at half the limit. kind "counters": a
   * card of this player has more counters of one kind than FT_MAX_COUNTERS (no warning: counters double at once).
   * reached = true: more than the limit, the game ends in a draw and gameOver follows. count: permanents or counters.
   */
  | {
      readonly type: "boardLimit";
      readonly reached: boolean;
      readonly kind: BoardLimitKind;
      readonly playerName: string;
      readonly count: number;
      readonly limit: number;
    }
  /** winner = winner of this game (null = draw). match = score when the room plays a match of several games. */
  | { readonly type: "gameOver"; readonly winner: string | null; readonly match: MatchInfo | null }
  | { readonly type: "error"; readonly code: string; readonly text: string }
  | { readonly type: "pong" }
  /** Sent once after createRoom/joinRoom. Keep `token` to resume the seat after a lost connection. */
  | { readonly type: "joined"; readonly roomCode: string; readonly seat: number; readonly token: string }
  /**
   * Sent once after watchRoom (phase 051), with the name the players see. From then on room, and while a game runs
   * state (youId null), gameLog, coinFlip and gameOver, with only the cards every player may see.
   */
  | { readonly type: "watching"; readonly roomCode: string; readonly name: string }
  /** Room overview; sent to everyone in the room whenever a seat or the phase changes. */
  | {
      readonly type: "room";
      readonly code: string;
      readonly phase: RoomPhase;
      readonly seats: readonly SeatState[];
      /** Chosen by the room's creator (phase 039); every deck must fit it. */
      readonly mode: GameMode;
      /** The Forge puzzle this room plays (phase 053), null for normal games. */
      readonly puzzle: PuzzleInfo | null;
      /** Names of the people watching (phase 051). */
      readonly spectators: readonly string[];
      /** The test scenario this room plays (phase 059), null for normal games and puzzles. */
      readonly scenario: ScenarioInfo | null;
    }
  /** Answer to setDeck. `text` = the reason when not ok (e.g. unknown card names). */
  | { readonly type: "deckResult"; readonly ok: boolean; readonly cardCount: number; readonly text: string | null }
  /**
   * Answer to getDraftSets: the sets a draft can use, newest first, the gateway's default, Forge's cubes by name and
   * its themes for random sets.
   */
  | {
      readonly type: "draftSets";
      readonly sets: readonly DraftSet[];
      readonly defaultSet: string;
      readonly cubes: readonly DraftCube[];
      readonly themes: readonly DraftTheme[];
    }
  /** Sent once after createDraft/joinDraft (and after resumeDraft). Keep `token` for resumeDraft. */
  | { readonly type: "draftJoined"; readonly code: string; readonly seat: number; readonly token: string }
  /**
   * Draft overview; sent to everyone in the draft on every change. host = seat that chooses the settings.
   * round/pick = current pack (1-based) and pick within it; timerSeconds = pick timer, 0 = off.
   * seed = 16 hex digits, or null: random, or not for your eyes now, because anybody could look up the packs with it.
   * Lobby: only the host gets it, and only one they typed. Draft: after the last pick. Sealed: never.
   */
  | {
      readonly type: "draft";
      readonly code: string;
      readonly phase: DraftPhase;
      readonly host: number;
      readonly format: PodFormat;
      /** Games per match between players of this pod: 1 or 3. */
      readonly bestOf: number;
      readonly setCode: string;
      readonly setName: string;
      readonly seed: string | null;
      readonly seats: readonly DraftSeatState[];
      readonly round: number;
      readonly pick: number;
      readonly rounds: number;
      readonly timerSeconds: number;
      /** Finished matches, oldest first. */
      readonly results: readonly MatchResult[];
      /** One row per seat, best first (match wins, then fewer match losses, then game difference, then seat). */
      readonly standings: readonly Standing[];
      /** How the sets were chosen (phase 052); setCode/setName = the first round's set. */
      readonly setMode: DraftSetMode;
      /** The set of each pack round, in round order; empty for a cube. */
      readonly sets: readonly DraftSet[];
      /** The cube when setMode is "cube" (setCode is "" then, setName the cube's name), otherwise null. */
      readonly cube: DraftCube | null;
      /** Id of the theme random sets are drawn from, null = from all sets (and for the other modes). */
      readonly theme: string | null;
    }
  /**
   * Your current pack (only ever sent to its seat). `cards` is empty while you wait for the others.
   * Send draftPick with this `step`. secondsLeft = pick timer, null = no timer.
   */
  | {
      readonly type: "draftPack";
      readonly step: number;
      readonly round: number;
      readonly pick: number;
      readonly cards: readonly DraftCard[];
      readonly secondsLeft: number | null;
      /**
       * Forge's pick tip (phase 060): indices into cards of what Forge's draft AI would pick in your place, best
       * first, at most 3. Counts your earlier picks and colours (CardRanker.rankCardsInPack). Empty with no cards.
       */
      readonly topPicks: readonly number[];
    }
  /** Your picks so far, in pick order (only ever sent to their seat). Deck building refers to these indices. */
  | { readonly type: "draftPool"; readonly cards: readonly DraftCard[] }
  /** Answer to suggestLands: Forge's number of each basic land, in the order of submitDraftDeck.lands. */
  | { readonly type: "suggestedLands"; readonly lands: readonly number[] }
  /** Answer to suggestDeck: the deck Forge's AI would build from your pool, as in submitDraftDeck. */
  | { readonly type: "suggestedDeck"; readonly main: readonly number[]; readonly lands: readonly number[] }
  /** The pick log, sent to everyone when the draft is over. */
  | { readonly type: "draftLog"; readonly log: DraftLog }
  /** Answer to replayDraft: the draft as Forge replayed it (phase 015). */
  | { readonly type: "draftReplay"; readonly replay: DraftReplay }
  // ---- deck editor (phase 016)
  /**
   * Answer to searchCards. searchId = the request's, so the client can drop answers to older searches.
   * cards = one printing per card name (the one Forge prefers), the matches from offset on (the request's);
   * more = Forge found more after them; total = how many cards match in all (protocol 70).
   * suggested = whom the suggestions are about if searchCards.suggestFor was set, else null (phase 079).
   */
  | {
      readonly type: "cardSearch";
      readonly searchId: number;
      readonly offset: number;
      readonly cards: readonly DraftCard[];
      readonly more: boolean;
      readonly total: number;
      readonly suggested: SuggestedFor | null;
    }
  /** Answer to getDeckFormats: Forge's names of the constructed formats a deck can be checked against. */
  | { readonly type: "deckFormats"; readonly formats: readonly string[] }
  /**
   * Answer to checkDeck. legal = Forge found no problem. unknownCards = names Forge does not know.
   * problems = Forge's own descriptions (English), e.g. too few cards or banned cards.
   */
  | {
      readonly type: "deckCheck";
      readonly checkId: number;
      readonly format: string | null;
      readonly legal: boolean;
      readonly mainCount: number;
      readonly sideboardCount: number;
      readonly unknownCards: readonly string[];
      readonly problems: readonly string[];
    }
  /**
   * Answer to checkDeckFormats, one entry per deck in the order asked. formats = names from deckFormats
   * in which Forge finds no problem with the deck (empty: legal nowhere, e.g. unknown cards); colors = the deck's
   * colours (phase 035).
   */
  | { readonly type: "deckLegality"; readonly decks: readonly LegalFormats[] }
  /** Answer to getPrecons (phase 033): all of Forge's preconstructed decks, sorted by name. */
  | { readonly type: "precons"; readonly decks: readonly Precon[] }
  /** Answer to getPreconDeck: deck = text list as in setDeck, null when the id is unknown. */
  | { readonly type: "preconDeck"; readonly id: string; readonly deck: string | null }
  // ---- cards of a deck (phase 041)
  /** Answer to lookupCards: one entry per distinct name, in the order asked. */
  | { readonly type: "cardLookup"; readonly cards: readonly FoundCard[] }
  /**
   * Answer to loadDeckLink (phase 075): link as asked; name and deck (a text list as in setDeck), or both null and
   * problem = why it did not work (English).
   */
  | {
      readonly type: "deckFromLink";
      readonly link: string;
      readonly name: string | null;
      readonly deck: string | null;
      readonly problem: string | null;
    }
  // ---- puzzles (phase 053)
  /** Answer to getPuzzles: Forge's puzzles, sorted by name. */
  | { readonly type: "puzzles"; readonly puzzles: readonly PuzzleInfo[] }
  // ---- test scenarios (phase 066)
  /** Answer to getScenarios: the two-player test scenarios the gateway offers, sorted by name. */
  | { readonly type: "scenarios"; readonly scenarios: readonly ScenarioInfo[] };

/**
 * One of Forge's puzzles (phase 053), from its file: id = file name; difficulty and description may be null; goal =
 * Forge's goal text ("Win", "Survive", ...); turns = the turn by which the goal must be reached. Forge enforces the
 * goal with a "Puzzle Goal" card in your command zone.
 */
export interface PuzzleInfo {
  readonly id: string;
  readonly name: string;
  readonly difficulty: string | null;
  readonly goal: string;
  readonly turns: number;
  readonly description: string | null;
}

/**
 * What a test scenario is for (phase 059), from the comment lines at the top of its start-state file: name = file
 * name without ".txt"; goal = what it is about; steps = what to do, in order (may be empty); expect = what should
 * happen, null when the file does not say. Written by whoever wrote the file, in English, not translated.
 */
export interface ScenarioInfo {
  readonly name: string;
  readonly goal: string;
  readonly steps: readonly string[];
  readonly expect: string | null;
}

/**
 * One looked-up card name (phase 041): name as asked, card = the printing Forge loads for that name in a deck,
 * null when Forge does not know the name.
 */
export interface FoundCard {
  readonly name: string;
  readonly card: DraftCard | null;
}

/** Where a preconstructed deck comes from: Forge's quest decks, its commander decks, or our own list (phase 084). */
export type PreconSource = "quest" | "commander" | "extra";

/**
 * Which kind of product a preconstructed deck was (phase 084), to group the list: duel = Duel Decks and Premium Decks,
 * tournament = World Championship and Pro Tour decks, challenger = Challenger and Event Decks, theme = theme decks,
 * intro = Intro and Clash Packs, starter = Planeswalker, welcome, starter kit and Game Night decks; other = unknown.
 */
export type PreconKind = "commander" | "duel" | "tournament" | "challenger" | "theme" | "intro" | "starter" | "other";

/**
 * One of Forge's preconstructed decks (phase 033). Every field comes from Forge: set, setName and year from the
 * deck's edition (null when Forge knows none); colors = letters of WUBRG ("" = colourless); formats = as in
 * LegalFormats; description = Forge's text or null; cards = cards as played (a commander counts as main deck).
 */
export interface Precon {
  readonly id: string;
  readonly name: string;
  readonly source: PreconSource;
  readonly kind: PreconKind;
  readonly set: string | null;
  readonly setName: string | null;
  readonly year: number | null;
  readonly colors: string;
  readonly formats: readonly string[];
  readonly description: string | null;
  readonly cards: number;
  /** A Commander deck (phase 039): its commander is in the Commander section; offered only in Commander rooms. */
  readonly commander: boolean;
  /** Names of the cards in the Commander section (phase 086): one, or two partners; empty without a commander. */
  readonly commanders: readonly string[];
}

/**
 * Formats one saved deck is legal in (phase 023). id = the client's deck id from checkDeckFormats. colors = Forge's
 * colours of the main deck's cards as letters of WUBRG, as for Precon ("" = colourless or unreadable; phase 035).
 * Why the deck is not legal elsewhere (phase 038), all of it Forge's verdict: unknownCards = names Forge does not
 * know; problems = what fails in every format (unreadable list, deck size, copies, sideboard size); formatProblems =
 * Forge's text for each format whose own rules fail (sets, banned or restricted cards), may span several lines.
 */
export interface LegalFormats {
  readonly id: string;
  readonly formats: readonly string[];
  readonly colors: string;
  readonly unknownCards: readonly string[];
  readonly problems: readonly string[];
  readonly formatProblems: readonly FormatProblem[];
  /** Forge's statistics of the cards it knows (phase 075); null when the list cannot be read. */
  readonly analysis: DeckAnalysis | null;
  /** Forge's Commander bracket (phase 075); null for a deck without a commander. */
  readonly bracket: DeckBracket | null;
}

/** Colours in Forge's order, C = colourless. */
export type ManaLetter = "W" | "U" | "B" | "R" | "G" | "C";

/**
 * Forge's statistics of a deck (phase 075), main deck and commander together. averageManaValue is without lands; curve =
 * cards by mana value 0 to 7 and "8 or more" (9 steps); manaSymbols = coloured symbols in the costs; landSources = lands
 * that make a colour; uncastable = cards the deck cannot pay for with its colours; points = Forge's lines for formats
 * with a points list, or null.
 */
export interface DeckAnalysis {
  readonly cards: number;
  readonly lands: number;
  readonly averageManaValue: number;
  readonly curve: readonly CurveStep[];
  readonly manaSymbols: Readonly<Record<ManaLetter, number>>;
  readonly landSources: Readonly<Record<ManaLetter, number>>;
  readonly uncastable: readonly string[];
  readonly points: string | null;
}

/** Cards of one mana value: permanents, and instants and sorceries. */
export interface CurveStep {
  readonly permanents: number;
  readonly spells: number;
}

/**
 * The lowest Commander bracket (1 to 4) Forge finds fitting for a deck, and why: Forge's own text, sections separated by
 * empty lines, the cards of a section indented.
 */
export interface DeckBracket {
  readonly bracket: number;
  readonly explanation: string;
}

/** Forge's reason why a deck is not legal in one format, e.g. the banned cards it contains (phase 038). */
export interface FormatProblem {
  readonly format: string;
  readonly problem: string;
}

/** A saved deck to check (phase 023): the client's own id, sent back unchanged, and the text list. */
export interface DeckToCheck {
  readonly id: string;
  readonly deck: string;
}

// ---------------------------------------------------------------- booster draft (phase 010)

/** A set a draft can use (Forge edition code and name). */
export interface DraftSet {
  readonly code: string;
  readonly name: string;
}

/**
 * How a draft's sets are chosen (phase 052): one set for every round, one set per round chosen by the host, or
 * three different sets drawn at random from the seed (a new seed draws new sets). Or no set but a cube: packs of 15
 * cards dealt from one card list, each card at most as often as it is listed.
 */
export type DraftSetMode = "one" | "perRound" | "random" | "cube";
export const DRAFT_SET_MODES = ["one", "perRound", "random", "cube"] as const;

/** A theme of Forge's that random sets can be drawn from, e.g. only core sets or one plane. */
export interface DraftTheme {
  /** Forge's tag, e.g. "CORE_SET". */
  readonly id: string;
  /** Forge's English label. */
  readonly name: string;
  /** How many sets belong to it, at least 3. */
  readonly sets: number;
}

/** The cube the host chose: one of Forge's (id from draftSets, name and text null) or an own text list (id null). */
export interface CubeChoice {
  readonly id: string | null;
  readonly name: string | null;
  readonly text: string | null;
}

/** A cube as everyone in the draft sees it. */
export interface DraftCube {
  /** Forge's cube, null for an own list. */
  readonly id: string | null;
  readonly name: string;
  /** Cards that can be dealt. */
  readonly cards: number;
  /** How many seats (at most 8) the cards are enough for: in a draft, in a sealed event. */
  readonly draftSeats: number;
  readonly sealedSeats: number;
  /** Listed cards that are not dealt because Forge would ask questions about them during the draft (Conspiracy). */
  readonly leftOut: readonly string[];
}

/** The cube of a pick log: the dealt cards in dealing order, as Forge's "Name|SET|art number". */
export interface DraftLogCube {
  readonly name: string;
  readonly cards: readonly string[];
}

/** draft = booster draft, sealed = every player opens six boosters (phase 012). */
export type PodFormat = "draft" | "sealed";
export const POD_FORMATS = ["draft", "sealed"] as const;

/** Games one player has won in the current match. */
export interface MatchScore {
  readonly name: string;
  readonly wins: number;
}

/**
 * Score of a match of several games, sent with gameOver. game = games played so far, scores = games won per
 * player, over = match decided, winner = match winner (null while not over or when nobody won).
 */
export interface MatchInfo {
  readonly game: number;
  readonly bestOf: number;
  readonly scores: readonly MatchScore[];
  readonly over: boolean;
  readonly winner: string | null;
}

/** A finished match of a pod: the two seats, games won by each, and the winning seat (null = nobody). */
export interface MatchResult {
  readonly seatA: number;
  readonly seatB: number;
  readonly winsA: number;
  readonly winsB: number;
  readonly winner: number | null;
}

/** One row of a pod's standings. */
export interface Standing {
  readonly seat: number;
  readonly matchWins: number;
  readonly matchLosses: number;
  readonly gameWins: number;
  readonly gameLosses: number;
}

/** lobby = seats and settings, drafting = picking, building = draft over: build decks and play. */
export type DraftPhase = "lobby" | "drafting" | "building";

/** One card in a pack or pool, as Forge describes the printing. Texts come from Forge (English). */
export interface DraftCard {
  readonly name: string;
  readonly manaCost: string | null;
  readonly typeLine: string;
  readonly text: string;
  /** Printed power/toughness/loyalty as Forge has them (may be "*"); null if the card has none. */
  readonly power: string | null;
  readonly toughness: string | null;
  readonly loyalty: string | null;
  /** Forge's short rarity: L (basic land), C, U, R, M (mythic), S (special), T, ?. */
  readonly rarity: string;
  /** Forge's colours of the card as letters in WUBRG order, "" = colourless. For grouping only. */
  readonly colors: string;
  readonly setCode: string;
  /** Image id for /img/<imageKey>, as CardState.imageKey; null = show text. */
  readonly imageKey: string | null;
  /**
   * Forge's pick score for the card in its set (CardRanker.getRawScore: 0-100, higher = picked earlier), a whole
   * number. Relative to the set, not a deck fit. null (or missing, protocol 52 and older) = basic land or no ranking.
   */
  readonly rating?: number | null;
  /**
   * The frame of the art-only card face, as CardState.frameColors (protocol 62). null or missing (older gateways) =
   * plain frame.
   */
  readonly frameColors?: string | null;
  /** Forge's mana value of the card, 0 for lands (protocol 63). For the columns of the deck editor only. */
  readonly manaValue?: number;
}

/** One seat of a draft as everyone sees it: never the seat's cards, only counts. */
export interface DraftSeatState {
  readonly seat: number;
  /** "ai" = Forge AI drafter. A human seat with name null is still free (becomes AI at start). */
  readonly kind: SeatKind;
  readonly name: string | null;
  readonly connected: boolean;
  /** Human seat currently picked by the AI (handed over while its player was away). */
  readonly auto: boolean;
  /** Cards picked so far. */
  readonly picks: number;
  /** Still has to pick from the current pack (drafting only). */
  readonly picking: boolean;
  /** Has a deck to play with (building only; AI seats always). */
  readonly deckOk: boolean;
  /** Seat this player wants to play against (building only); a match starts when two humans choose each other. */
  readonly opponent: number | null;
}

/** One seat of a pick log. */
export interface DraftLogSeat {
  readonly seat: number;
  readonly kind: SeatKind;
  readonly name: string | null;
}

/**
 * One pick. step = global pick number (1 = first pick of pack 1), index = position of the card in the
 * pack the seat saw. auto = a human seat's pick that Forge's AI made (pick timer, seat handed to the AI).
 */
export interface DraftPick {
  readonly step: number;
  readonly seat: number;
  readonly index: number;
  readonly card: string;
  readonly auto: boolean;
}

/**
 * Everything needed to replay a draft exactly: seed + set + seats give the packs and every AI pick,
 * the human picks are listed. Within a step the picks are sorted by seat. format = layout version (1).
 */
export interface DraftLog {
  readonly format: number;
  readonly setCode: string;
  /** 16 hex digits. */
  readonly seed: string;
  readonly seats: readonly DraftLogSeat[];
  readonly picks: readonly DraftPick[];
  /** The set of each pack round when they differ (phase 052); null = setCode in every round (also older logs). */
  readonly setCodes: readonly string[] | null;
  /** The cube drafted instead of a set (setCode is "" then); null = none (also older logs). */
  readonly cube: DraftLogCube | null;
}

/**
 * The pack one seat saw at the start of a step: cards = indices into DraftReplay.cards in Forge's
 * order; picked = positions in cards that the seat took in this step (usually one, more when a card
 * lets the player pick again, none when the seat had no pack).
 */
export interface DraftReplaySeatPack {
  readonly seat: number;
  readonly cards: readonly number[];
  readonly picked: readonly number[];
}

/** One step of a replayed draft: every seat's pack before anyone picked. round/pick are 1-based; packs in seat order. */
export interface DraftReplayStep {
  readonly step: number;
  readonly round: number;
  readonly pick: number;
  readonly packs: readonly DraftReplaySeatPack[];
}

/**
 * A pick log replayed by Forge (phase 015). Every distinct card is listed once in cards; packs refer to
 * it by index. picks = the picks as Forge replayed them. firstDifference = index of the first pick of
 * the uploaded log that the replay did not reproduce (another Forge version?), null = identical.
 */
export interface DraftReplay {
  readonly setCode: string;
  readonly setName: string;
  readonly seed: string;
  readonly seats: readonly DraftLogSeat[];
  readonly cards: readonly DraftCard[];
  readonly steps: readonly DraftReplayStep[];
  readonly picks: readonly DraftPick[];
  readonly firstDifference: number | null;
  /** The set of each pack round (phase 052); setCode/setName = the first one. A cube: empty, "" and its name. */
  readonly sets: readonly DraftSet[];
}

/**
 * One line of Forge's game log (phase 036). text = Forge's English line; card names may carry their id
 * in parentheses ("Grizzly Bears (57)"), never that of a card hidden from you; cardId = the card the line is about, null if none or hidden from you.
 */
export interface LogEntry {
  readonly kind: LogKind;
  readonly text: string;
  readonly cardId: number | null;
}

/**
 * One kind of game event in a "gameEvents" batch (phase 049). playerId = the player who drew, was dealt the damage or
 * whose spell or ability was countered; count = how often in this batch (at least 1). Never a card.
 */
export interface GameEventEntry {
  readonly kind: GameEventKind;
  readonly playerId: number;
  readonly count: number;
}

/** draw = a card from a library to a hand; damage = to a player, not in combat; countered = left the stack unresolved. */
export type GameEventKind = "draw" | "damage" | "combatDamage" | "countered";

/** Forge's log entry type (GameLogEntryType in camel case); the gateway sends those of Forge's default detail level. */
export type LogKind =
  | "gameOutcome"
  | "matchResults"
  | "sideboard"
  | "turn"
  | "mulligan"
  | "ante"
  | "draft"
  | "zoneChange"
  | "playerControl"
  | "damage"
  | "life"
  | "land"
  | "discard"
  | "combat"
  | "information"
  | "stackResolve"
  | "stackAdd"
  | "effectReplaced"
  | "mana"
  | "phase";

/** A tip: play a land, cast a spell, activate an ability, play nothing, or no answer in time. */
export type TipKind = "land" | "spell" | "ability" | "pass" | "none";

export const SERVER_MESSAGE_TYPES = [
  "welcome",
  "joined",
  "watching",
  "room",
  "deckResult",
  "draftSets",
  "draftJoined",
  "draft",
  "draftPack",
  "draftPool",
  "suggestedLands",
  "suggestedDeck",
  "draftLog",
  "draftReplay",
  "cardSearch",
  "deckFormats",
  "deckCheck",
  "deckLegality",
  "precons",
  "preconDeck",
  "cardLookup",
  "deckFromLink",
  "puzzles",
  "scenarios",
  "state",
  "prompt",
  "buttons",
  "selection",
  "request",
  "requestCancelled",
  "notice",
  "coinFlip",
  "diceRoll",
  "flipOntoBattlefield",
  "tip",
  "tipTaken",
  "drawOffer",
  "gameLog",
  "gameEvents",
  "boardLimit",
  "gameOver",
  "error",
  "pong",
] as const;

// ---------------------------------------------------------------- client -> server

export type ClientAction =
  | { readonly kind: "selectCard"; readonly cardId: number }
  /** A click on the first card that takes the others along, e.g. a pile of equal attackers (phase 076). */
  | { readonly kind: "selectCards"; readonly cardIds: readonly number[] }
  | { readonly kind: "selectPlayer"; readonly playerId: number }
  /** Click on a stack item Forge offers as a target (selection.targets with kind "stack"). */
  | { readonly kind: "selectStackItem"; readonly stackId: number }
  | { readonly kind: "ok" }
  | { readonly kind: "cancel" }
  | { readonly kind: "useMana"; readonly color: ManaColor }
  /**
   * Where Forge stops to give you priority with an empty stack: phases in your own turn and in the
   * opponents' turns. Every other phase is skipped (Forge's YieldUpdate.SkipPhase). Forge still asks
   * whenever it needs a decision (attackers, blockers, targets) or something is on the stack.
   * Sent at game start (also after a reconnect) and on every change.
   */
  | { readonly kind: "setPhaseStops"; readonly ownTurn: readonly Phase[]; readonly opponentTurn: readonly Phase[] }
  /** Pass priority until the end of the turn (Forge's auto-pass; Forge's Cancel button disarms it). */
  | { readonly kind: "passUntilEndOfTurn" }
  /**
   * Pass until everything on the stack has resolved. Forge stops early if an opponent casts a spell or attacks
   * you; its Cancel button stops it too. Ignored while the stack is empty.
   */
  | { readonly kind: "passUntilStackEmpty" }
  /**
   * Pass until this phase of this player's next turn that reaches it (phase 076). Forge stops early if an opponent
   * casts a spell or attacks you. Not for UNTAP and CLEANUP.
   */
  | { readonly kind: "passUntil"; readonly playerId: number; readonly phase: Phase }
  /** Ends passUntil early: Forge asks again at your own stops. */
  | { readonly kind: "stopPassUntil" }
  /**
   * Answers the open "you may" question (prompt.canRemember) and every later one about the same ability, until the
   * game ends or stopAutoYield. Ignored for any other prompt.
   */
  | { readonly kind: "alwaysAnswer"; readonly yes: boolean }
  /** Pass for this ability of this card whenever it is on top of the stack, until the game ends (Forge's auto-yield). */
  | { readonly kind: "startAutoYield"; readonly stackId: number }
  /** Ask what Forge's AI would play (answer: tip). Only while buttons.tip is true, otherwise ignored. */
  | { readonly kind: "askTip" }
  /** Ask again; id from GameState.autoYields. */
  | { readonly kind: "stopAutoYield"; readonly id: number }
  | { readonly kind: "undo" }
  /** Gives up the current game (in a match of several games, only this game). */
  | { readonly kind: "concede" }
  /** Between the games of a match: ready for the next game. The next game starts when every player is. */
  | { readonly kind: "nextGame" }
  /**
   * Offer the other players a draw (Forge's drawOfferAction OFFER; answer: drawOffer). While an offer is open,
   * Forge only shows it again to whoever still has to answer.
   */
  | { readonly kind: "offerDraw" }
  /** Answer an open draw offer (Forge's drawOfferAction ACCEPT or DECLINE). Ignored when there is none. */
  | { readonly kind: "answerDraw"; readonly accept: boolean }
  /**
   * Move one of your own hand cards to another place in your hand (Forge's reorderHand): index = its new
   * position, counted from 0 in the hand as it is now. Only the order changes; the next state shows it.
   */
  | { readonly kind: "reorderHand"; readonly cardId: number; readonly index: number };
export const ACTION_KINDS = [
  "selectCard",
  "selectCards",
  "selectPlayer",
  "selectStackItem",
  "ok",
  "cancel",
  "useMana",
  "undo",
  "concede",
  "setPhaseStops",
  "passUntilEndOfTurn",
  "passUntilStackEmpty",
  "passUntil",
  "stopPassUntil",
  "alwaysAnswer",
  "startAutoYield",
  "stopAutoYield",
  "askTip",
  "nextGame",
  "offerDraw",
  "answerDraw",
  "reorderHand",
] as const;

/** How strong the AI opponent plays; the gateway maps it to one of Forge's AI profiles. */
export type AiLevel = "normal" | "hard" | "hardest";

export type ClientMessage =
  /**
   * Opens a room on seat 0. Decks are plain text lists ("4 Lightning Bolt"). `opponent: "ai"` fills every other seat
   * with the Forge AI (the first gets `aiDeck`, the others Forge's choice for the mode) (`aiDeck: null` = gateway default, in Commander a random commander precon, in Brawl a deck Forge builds
   * around a random Brawl commander; `aiLevel: null` = Forge's default profile). `mode` (phase 039): every deck of
   * the room must fit it.
   */
  | {
      readonly type: "createRoom";
      readonly playerName: string;
      readonly opponent: SeatKind;
      readonly aiDeck: string | null;
      readonly aiLevel: AiLevel | null;
      readonly mode: GameMode;
      /**
       * Number of seats (phase 050): 2 to 4, more than 2 not in Constructed and Tiny Leaders; null = 2. Forge
       * sets the starting life for the player count.
       */
      readonly seats: number | null;
    }
  /**
   * The room's creator fills every free seat with the Forge AI (phase 050), each with Forge's choice of deck for the
   * room's mode. Only in the lobby; the game starts if every seat is then ready.
   */
  | { readonly type: "fillWithAi" }
  /** Takes a free seat of a room. The code is case-insensitive. */
  | { readonly type: "joinRoom"; readonly code: string; readonly playerName: string }
  /** Watch a room without a seat (phase 051): only what every player may see. Leave with leaveRoom. */
  | { readonly type: "watchRoom"; readonly code: string; readonly playerName: string }
  /** Re-attaches this connection to the seat the token was issued for. */
  | { readonly type: "resume"; readonly token: string }
  /** Deck as plain text list; only in the lobby. Answered with deckResult. */
  | { readonly type: "setDeck"; readonly deck: string }
  /** The game starts when every seat is ready. Only in the lobby. */
  | { readonly type: "setReady"; readonly ready: boolean }
  /**
   * The design of the own card backs (phase 045), in the lobby and during the game; answered with room. 1-32
   * characters a-z, 0-9 and "-" (otherwise error bad_card_back).
   */
  | { readonly type: "setCardBack"; readonly cardBack: string }
  /**
   * The own table background (phase 047), in the lobby and during the game; answered with room. style and motif
   * are 1-32 characters a-z, 0-9 and "-" each (otherwise error bad_background).
   */
  | { readonly type: "setBackground"; readonly style: string; readonly motif: string }
  /** Gives up the seat (concedes a running game). */
  | { readonly type: "leaveRoom" }
  | { readonly type: "action"; readonly action: ClientAction }
  | { readonly type: "reply"; readonly requestId: number; readonly value: ReplyValue }
  | { readonly type: "ping" }
  /** Asks for the sets a draft can use (answer: draftSets). */
  | { readonly type: "getDraftSets" }
  /**
   * Opens a draft and takes seat 0 as host. format null = "draft", bestOf null = 3 (1 or 3), setCode null =
   * gateway default, seed null = random (1-16 hex digits otherwise), seats null = gateway default (2-8).
   * setMode null = "one"; setCodes = one set per round for "perRound", otherwise null.
   */
  | {
      readonly type: "createDraft";
      readonly playerName: string;
      readonly format: PodFormat | null;
      readonly bestOf: number | null;
      readonly setCode: string | null;
      readonly seed: string | null;
      readonly seats: number | null;
      readonly setMode: DraftSetMode | null;
      readonly setCodes: readonly string[] | null;
    }
  /**
   * Host only, in the lobby: change format, match length, sets, seed (null = new random seed, in "random" mode
   * also new sets) and number of seats. keepSeed = the pod keeps its seed, whatever seed says (a random one is not
   * shown). setCodes = one set per round for "perRound", otherwise null. cube = the cube
   * for "cube" (null = keep the one already chosen), otherwise null. theme = for "random", the id of a theme from
   * draftSets (null = all sets), otherwise null. Errors: bad_cube, e.g. unknown card names; bad_set.
   */
  | {
      readonly type: "configureDraft";
      readonly format: PodFormat;
      readonly bestOf: number;
      readonly setCode: string;
      readonly seed: string | null;
      readonly seats: number;
      readonly setMode: DraftSetMode;
      readonly setCodes: readonly string[] | null;
      readonly cube: CubeChoice | null;
      readonly theme: string | null;
      readonly keepSeed: boolean;
    }
  /** Takes a free seat of a draft lobby. The code is case-insensitive. */
  | { readonly type: "joinDraft"; readonly code: string; readonly playerName: string }
  /** Re-attaches this connection to the draft seat the token was issued for. */
  | { readonly type: "resumeDraft"; readonly token: string }
  /** Gives up the draft seat (during the draft it is handed to the AI). */
  | { readonly type: "leaveDraft" }
  /** Host only: starts the draft; free seats become AI drafters. Error cube_too_small: the cube lacks cards for the seats. */
  | { readonly type: "startDraft" }
  /** Picks card `index` of the pack sent with `step`. */
  | { readonly type: "draftPick"; readonly step: number; readonly index: number }
  /** Host (or anyone while the host is away): an absent player's seat is picked by the AI until they return. */
  | { readonly type: "handToAi"; readonly seat: number }
  /**
   * Deck from the draft pool: `main` = indices into draftPool, `lands` = basic lands to add in WUBRG
   * order (Plains, Island, Swamp, Mountain, Forest). The rest of the pool is the sideboard. Answer: deckResult.
   */
  | { readonly type: "submitDraftDeck"; readonly main: readonly number[]; readonly lands: readonly number[] }
  /** Asks Forge which basic lands fit these pool cards (indices into draftPool). Answer: suggestedLands. */
  | { readonly type: "suggestLands"; readonly main: readonly number[] }
  /** Asks for the deck Forge's AI would build from your pool. Answer: suggestedDeck, or error no_suggestion. */
  | { readonly type: "suggestDeck" }
  /** Building only: the seat to play against (null = none). AI seats start a match at once. */
  | { readonly type: "chooseOpponent"; readonly seat: number | null }
  /** Replays a downloaded pick log (needs no room or draft seat). Answer: draftReplay, or error replay_running/replay_busy/bad_log/bad_set/replay_mismatch. */
  | { readonly type: "replayDraft"; readonly log: DraftLog }
  // ---- deck editor (phase 016), usable without a room or draft
  /**
   * Searches Forge's card database for `query` in name, type line or rules text (case-insensitive).
   * colors = WUBRG and C (colourless) letters, a card matches if it has any of them ("" = all colours).
   * query may also hold Forge's search shortcuts ("t:goblin mv<=2 -c:r", see CardQuery in the gateway).
   * format = only cards Forge allows in that format (a name from deckFormats), null = all. Answer: cardSearch.
   * offset, limit: which part of the matches to send (protocol 64), e.g. 0 and 32, then 32 and 32 for the next ones;
   * the gateway sends at most FT_CARD_SEARCH_LIMIT cards per answer, whatever limit asks for.
   * suggestFor (phase 079): only cards often played with this deck's commander, the most played ones first;
   * null = all cards.
   * germanNames (protocol 79): also find cards by the German names Forge comes with, and sort by them.
   */
  | {
      readonly type: "searchCards";
      readonly searchId: number;
      readonly query: string;
      readonly colors: string;
      readonly format: string | null;
      readonly offset: number;
      readonly limit: number;
      readonly suggestFor: SuggestFor | null;
      readonly germanNames: boolean;
    }
  /** Asks for the formats a deck can be checked against. Answer: deckFormats. */
  | { readonly type: "getDeckFormats" }
  /**
   * Lets Forge check a deck text list (as setDeck) for a format (a name from deckFormats).
   * format null = only check that Forge knows every card. Answer: deckCheck.
   */
  | { readonly type: "checkDeck"; readonly checkId: number; readonly deck: string; readonly format: string | null }
  /** Asks in which of the deckFormats each deck is legal. Answer: deckLegality. */
  | { readonly type: "checkDeckFormats"; readonly decks: readonly DeckToCheck[] }
  /** Asks for Forge's preconstructed decks (phase 033). Answer: precons. */
  | { readonly type: "getPrecons" }
  /** Asks for the text list of one precon (an id from precons). Answer: preconDeck. */
  | { readonly type: "getPreconDeck"; readonly id: string }
  /** Asks for the cards of these names, e.g. a deck list's, to show them (phase 041). Answer: cardLookup. */
  | { readonly type: "lookupCards"; readonly names: readonly string[] }
  /** Loads the deck behind a link to Moxfield, Archidekt, TappedOut or MTGGoldfish (phase 075). Answer: deckFromLink. */
  | { readonly type: "loadDeckLink"; readonly link: string }
  // ---- puzzles (phase 053)
  /** Answered with puzzles. */
  | { readonly type: "getPuzzles" }
  /** Opens a room with one of Forge's puzzles (id from puzzles, or "HowToPlay" for its practice game, phase 080) against Forge's AI; it starts at once. */
  | { readonly type: "startPuzzle"; readonly playerName: string; readonly puzzleId: string }
  // ---- test scenarios (phase 059)
  /** Answered with scenarios (phase 066; only when welcome says scenarios). */
  | { readonly type: "getScenarios" }
  /**
   * Opens a room with a test scenario against Forge's AI; it starts at once. scenario = a name from scenarios
   * (phase 066), null = the one welcome names.
   */
  | { readonly type: "startScenario"; readonly playerName: string; readonly scenario: string | null };

export const CLIENT_MESSAGE_TYPES = [
  "createRoom",
  "fillWithAi",
  "joinRoom",
  "watchRoom",
  "resume",
  "setDeck",
  "setReady",
  "setCardBack",
  "setBackground",
  "leaveRoom",
  "action",
  "reply",
  "ping",
  "getDraftSets",
  "createDraft",
  "configureDraft",
  "joinDraft",
  "resumeDraft",
  "leaveDraft",
  "startDraft",
  "draftPick",
  "handToAi",
  "submitDraftDeck",
  "suggestLands",
  "suggestDeck",
  "chooseOpponent",
  "replayDraft",
  "searchCards",
  "getDeckFormats",
  "checkDeck",
  "checkDeckFormats",
  "getPrecons",
  "getPreconDeck",
  "lookupCards",
  "loadDeckLink",
  "getPuzzles",
  "startPuzzle",
  "getScenarios",
  "startScenario",
] as const;

// ---------------------------------------------------------------- compile-time checks: lists == unions

type Equals<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false;
type Assert<T extends true> = T;
export type ProtocolListsMatch = [
  Assert<Equals<ServerMessage["type"], (typeof SERVER_MESSAGE_TYPES)[number]>>,
  Assert<Equals<ClientMessage["type"], (typeof CLIENT_MESSAGE_TYPES)[number]>>,
  Assert<Equals<RequestPayload["kind"], (typeof REQUEST_KINDS)[number]>>,
  Assert<Equals<ReplyValue["kind"], (typeof REPLY_KINDS)[number]>>,
  Assert<Equals<ClientAction["kind"], (typeof ACTION_KINDS)[number]>>,
];
