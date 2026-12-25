package forgetable.gateway.protocol;

import com.fasterxml.jackson.annotation.JsonSubTypes;
import com.fasterxml.jackson.annotation.JsonTypeInfo;
import java.util.List;

/** Gateway -> browser. The JSON field "type" selects the variant. Mirrors ServerMessage in messages.ts. */
@JsonTypeInfo(use = JsonTypeInfo.Id.NAME, property = "type")
@JsonSubTypes({
    @JsonSubTypes.Type(value = ServerMessage.Welcome.class, name = "welcome"),
    @JsonSubTypes.Type(value = ServerMessage.State.class, name = "state"),
    @JsonSubTypes.Type(value = ServerMessage.Prompt.class, name = "prompt"),
    @JsonSubTypes.Type(value = ServerMessage.Buttons.class, name = "buttons"),
    @JsonSubTypes.Type(value = ServerMessage.Selection.class, name = "selection"),
    @JsonSubTypes.Type(value = ServerMessage.Request.class, name = "request"),
    @JsonSubTypes.Type(value = ServerMessage.RequestCancelled.class, name = "requestCancelled"),
    @JsonSubTypes.Type(value = ServerMessage.Notice.class, name = "notice"),
    @JsonSubTypes.Type(value = ServerMessage.CoinFlip.class, name = "coinFlip"),
    @JsonSubTypes.Type(value = ServerMessage.DiceRoll.class, name = "diceRoll"),
    @JsonSubTypes.Type(value = ServerMessage.FlipOntoBattlefield.class, name = "flipOntoBattlefield"),
    @JsonSubTypes.Type(value = ServerMessage.Tip.class, name = "tip"),
    @JsonSubTypes.Type(value = ServerMessage.TipTaken.class, name = "tipTaken"),
    @JsonSubTypes.Type(value = ServerMessage.DrawOffer.class, name = "drawOffer"),
    @JsonSubTypes.Type(value = ServerMessage.GameLogMessage.class, name = "gameLog"),
    @JsonSubTypes.Type(value = ServerMessage.GameEvents.class, name = "gameEvents"),
    @JsonSubTypes.Type(value = ServerMessage.BoardLimit.class, name = "boardLimit"),
    @JsonSubTypes.Type(value = ServerMessage.GameOver.class, name = "gameOver"),
    @JsonSubTypes.Type(value = ServerMessage.ProtocolError.class, name = "error"),
    @JsonSubTypes.Type(value = ServerMessage.Pong.class, name = "pong"),
    @JsonSubTypes.Type(value = ServerMessage.Joined.class, name = "joined"),
    @JsonSubTypes.Type(value = ServerMessage.Watching.class, name = "watching"),
    @JsonSubTypes.Type(value = ServerMessage.Room.class, name = "room"),
    @JsonSubTypes.Type(value = ServerMessage.DeckResult.class, name = "deckResult"),
    @JsonSubTypes.Type(value = ServerMessage.DraftSets.class, name = "draftSets"),
    @JsonSubTypes.Type(value = ServerMessage.DraftJoined.class, name = "draftJoined"),
    @JsonSubTypes.Type(value = ServerMessage.Draft.class, name = "draft"),
    @JsonSubTypes.Type(value = ServerMessage.DraftPack.class, name = "draftPack"),
    @JsonSubTypes.Type(value = ServerMessage.DraftPool.class, name = "draftPool"),
    @JsonSubTypes.Type(value = ServerMessage.SuggestedLands.class, name = "suggestedLands"),
    @JsonSubTypes.Type(value = ServerMessage.SuggestedDeck.class, name = "suggestedDeck"),
    @JsonSubTypes.Type(value = ServerMessage.DraftLogMessage.class, name = "draftLog"),
    @JsonSubTypes.Type(value = ServerMessage.DraftReplayMessage.class, name = "draftReplay"),
    @JsonSubTypes.Type(value = ServerMessage.CardSearch.class, name = "cardSearch"),
    @JsonSubTypes.Type(value = ServerMessage.DeckFormats.class, name = "deckFormats"),
    @JsonSubTypes.Type(value = ServerMessage.DeckCheck.class, name = "deckCheck"),
    @JsonSubTypes.Type(value = ServerMessage.DeckLegality.class, name = "deckLegality"),
    @JsonSubTypes.Type(value = ServerMessage.Precons.class, name = "precons"),
    @JsonSubTypes.Type(value = ServerMessage.PreconDeck.class, name = "preconDeck"),
    @JsonSubTypes.Type(value = ServerMessage.CardLookup.class, name = "cardLookup"),
    @JsonSubTypes.Type(value = ServerMessage.DeckFromLink.class, name = "deckFromLink"),
    @JsonSubTypes.Type(value = ServerMessage.Puzzles.class, name = "puzzles"),
    @JsonSubTypes.Type(value = ServerMessage.Scenarios.class, name = "scenarios"),
})
public sealed interface ServerMessage {

    /**
     * First message on every connection. scenario (phase 059): the test scenario every game of this gateway starts
     * from (FT_START_STATE), null on a normal gateway; the client can then start it at once with StartScenario.
     * scenarios (phase 066): true when the client may ask for a list of test scenarios (FT_SCENARIO_DIR).
     */
    record Welcome(int protocolVersion, ScenarioInfo scenario, boolean scenarios) implements ServerMessage {}

    record State(GameState state) implements ServerMessage {}

    /**
     * priority: Forge's plain priority prompt, its text only repeats what the state says. shownCard: the card of
     * cardId when it is not in the state but Forge shows it to this player with the prompt (phase 046), e.g. the
     * card an explore revealed; otherwise null. canRemember: a "you may" question Forge can answer by itself from now
     * on (ClientAction.AlwaysAnswer, phase 076).
     */
    record Prompt(String text, Integer cardId, boolean priority, CardState shownCard, boolean canRemember)
            implements ServerMessage {}

    /**
     * autoPay: OK is Forge's Auto button for the mana of a spell or ability the player is casting (see PaymentInfo).
     * autoPass: OK passes priority with something on the stack and Forge found nothing this player could do; with
     * an empty stack only after blockers are declared where the player set no stop (JsonGuiRemote).
     * autoEndMain: the same with an empty stack in this player's own main phase.
     * question: the buttons answer a yes/no question of Forge's (pay 2 life? keep the hand?).
     * mulligan: the step of the mulligan the buttons answer: "keep" (keep the opening hand? question is true too) or
     * "bottom" (choose the cards for the bottom of the library); null otherwise.
     * attack: Forge asks this player to declare attackers (InputAttack); OK confirms those chosen so far.
     * block: Forge asks this player to declare blockers (InputBlock); OK confirms those chosen so far.
     * tip: the player may ask for a tip now (ClientAction.AskTip).
     */
    record Buttons(
            String okLabel,
            String cancelLabel,
            boolean okEnabled,
            boolean cancelEnabled,
            boolean focusOk,
            boolean autoPay,
            boolean autoPass,
            boolean autoEndMain,
            boolean question,
            String mulligan,
            boolean attack,
            boolean block,
            boolean tip)
            implements ServerMessage {}

    /**
     * What the current prompt accepts and marks (Forge setSelection). autoTapIds is the part of actionableIds
     * the Auto button would tap (Forge lists those cards twice in actionable). shownCards are the cards of
     * cardIds that are not part of the state, e.g. the top cards of the library during a search, and the cards Forge
     * reveals to this player right now (showRevealedCards, not in cardIds: only to look at).
     * dropTargets (phase 047): while Forge waits for priority, the possible targets of actionable hand cards
     * (DropTargetFinder); a hand card without an entry may be dropped on anything.
     */
    record Selection(
            List<Integer> cardIds,
            int min,
            int max,
            List<EntityRef> targets,
            List<EntityRef> chosen,
            List<Integer> actionableIds,
            List<Integer> autoTapIds,
            List<CardState> shownCards,
            List<DropTargets> dropTargets)
            implements ServerMessage {}

    record Request(int requestId, RequestPayload request) implements ServerMessage {}

    record RequestCancelled(int requestId) implements ServerMessage {}

    /** level is "info", "warning" or "error". */
    record Notice(String level, String title, String text) implements ServerMessage {}

    /**
     * A coin flip (Forge's GameEventFlipCoin): playerId flipped heads or tails, or (startingToss) won the toss
     * for who goes first; heads is then true. Public, sent to everyone at the table.
     */
    record CoinFlip(int playerId, boolean heads, boolean startingToss) implements ServerMessage {}

    /**
     * Dice rolled (phase 056, Forge's GameEventRollDie): sides and result of each die rolled in one batch of game
     * events. Forge's event does not say who rolled. Public, sent to everyone at the table.
     */
    record DiceRoll(List<DieRoll> dice) implements ServerMessage {}

    record DieRoll(int sides, int result) {}

    /**
     * A card flipped onto the battlefield (phase 056; Chaos Orb, Falling Star; Forge's GameEventFlipOntoBattlefield
     * once it is finished): how often it turned over (0 = not at all, no effect) and the names of the cards it
     * landed on, null for a face-down card. All of them are on the battlefield or the stack, so public.
     */
    record FlipOntoBattlefield(int cardId, String cardName, int timesFlipped, List<String> hitNames)
            implements ServerMessage {}

    /**
     * Answer to askTip, only to the player who asked. kind is "land", "spell", "ability", "pass" or "none" (no
     * answer in time); the other fields are null for the last two.
     */
    record Tip(String kind, Integer cardId, String cardName, String ability) implements ServerMessage {}

    /** To the other players: somebody took a tip (not which one). */
    record TipTaken(String playerName) implements ServerMessage {}

    /**
     * A draw offer (phase 048), from Forge's updateDrawOffer: offererId = the player who offered; votes = every other
     * player's answer, vote "pending", "accepted" or "declined"; result = null while voting, then "accepted" or
     * "declined".
     */
    record DrawOffer(int offererId, List<DrawVote> votes, String result) implements ServerMessage {}

    /** One player's answer to a draw offer. */
    record DrawVote(int playerId, String vote) {}

    /**
     * JSON type "gameLog" (phase 036): Forge's game log, filtered for this player. entries = the lines since the last
     * gameLog, oldest first; reset = drop the log shown so far first (new game, reconnect, Forge's undo).
     */
    record GameLogMessage(boolean reset, List<LogEntry> entries) implements ServerMessage {}

    /**
     * JSON type "gameEvents" (phase 049): what just happened in the game, for sounds; one message per batch of Forge's
     * game events, to every player. Never sent again after a reconnect: a sound belongs to its moment.
     */
    record GameEvents(List<GameEventEntry> events) implements ServerMessage {}

    /**
     * JSON type "boardLimit": the board gets too large for the server. To everyone. kind "permanents": a player has
     * very many permanents; reached = false is a warning, once per game, at half the limit (FT_MAX_PERMANENTS). kind
     * "counters": a card of this player has more counters of one kind than FT_MAX_COUNTERS (no warning). reached =
     * true: more than the limit, the game ends in a draw and gameOver follows. count: permanents or counters.
     */
    record BoardLimit(boolean reached, String kind, String playerName, int count, int limit) implements ServerMessage {}

    /** winner = winner of this game (null = draw). match = score of a best-of match (phase 012), null for single games. */
    record GameOver(String winner, MatchInfo match) implements ServerMessage {}

    /** JSON type "error": something about the client's message was wrong. */
    record ProtocolError(String code, String text) implements ServerMessage {}

    record Pong() implements ServerMessage {}

    /** Sent once after createRoom/joinRoom. The token lets the client resume its seat later. */
    record Joined(String roomCode, int seat, String token) implements ServerMessage {}

    /**
     * Sent once after watchRoom (phase 051). From then on: room, and while a game runs state, gameLog, coinFlip and
     * gameOver, with only the cards every player may see.
     */
    record Watching(String roomCode, String name) implements ServerMessage {}

    /** phase is "lobby", "playing" or "finished". */
    /**
     * mode: the room's game mode, as in ClientMessage.CreateRoom. puzzle: the Forge puzzle the room plays (phase
     * 053), null for normal games. spectators: names of the people watching (phase 051). scenario: the test scenario
     * the room plays (phase 059), null for normal games and puzzles.
     */
    record Room(
            String code,
            String phase,
            List<SeatState> seats,
            String mode,
            PuzzleInfo puzzle,
            List<String> spectators,
            ScenarioInfo scenario)
            implements ServerMessage {}

    /** Answer to setDeck; text = reason when not ok. */
    record DeckResult(boolean ok, int cardCount, String text) implements ServerMessage {}

    // ------------------------------------------------------------------ booster draft (phase 010)

    /** The sets and Forge's own cubes a draft can use, and Forge's themes to draw random sets from. */
    record DraftSets(List<DraftSet> sets, String defaultSet, List<DraftCube> cubes, List<DraftTheme> themes)
            implements ServerMessage {}

    /** Sent once after createDraft/joinDraft/resumeDraft. The token lets the client resume its draft seat. */
    record DraftJoined(String code, int seat, String token) implements ServerMessage {}

    /**
     * phase is "lobby", "drafting" or "building". round/pick are 1-based. timerSeconds 0 = no pick timer.
     * format "draft" or "sealed", bestOf = games per match (phase 012); results and standings of finished matches.
     * setMode "one", "perRound" or "random" and sets = the set of each pack round (phase 052); setCode/setName =
     * the first round's set. setMode "cube": cube = the cube, setCode "", setName its name, sets empty; else cube null.
     * theme = id of the theme random sets were drawn from, null = from all sets (and for the other modes).
     * seed = 16 hex digits, null = random or not for this seat's eyes now (DraftPod.visibleSeed).
     */
    record Draft(
            String code,
            String phase,
            int host,
            String format,
            int bestOf,
            String setCode,
            String setName,
            String seed,
            List<DraftSeatState> seats,
            int round,
            int pick,
            int rounds,
            int timerSeconds,
            List<MatchResult> results,
            List<Standing> standings,
            String setMode,
            List<DraftSet> sets,
            DraftCube cube,
            String theme)
            implements ServerMessage {}

    /**
     * The seat's current pack, only ever sent to that seat. cards empty = waiting for the others. topPicks: indices
     * into cards of the cards Forge's draft AI would pick in this seat's place, best first, at most 3 (phase 060).
     */
    record DraftPack(int step, int round, int pick, List<DraftCard> cards, Integer secondsLeft, List<Integer> topPicks)
            implements ServerMessage {}

    /** The seat's picks in order, only ever sent to that seat. */
    record DraftPool(List<DraftCard> cards) implements ServerMessage {}

    /** Forge's suggestion: number of each basic land in WUBRG order. */
    record SuggestedLands(List<Integer> lands) implements ServerMessage {}

    /** The deck Forge's AI would build from the player's own pool: pool indices and basic lands in WUBRG order. */
    record SuggestedDeck(List<Integer> main, List<Integer> lands) implements ServerMessage {}

    /** JSON type "draftLog" (the name DraftLog is taken by the log itself). */
    record DraftLogMessage(DraftLog log) implements ServerMessage {}

    /** JSON type "draftReplay": answer to replayDraft (phase 015). */
    record DraftReplayMessage(DraftReplay replay) implements ServerMessage {}

    // ------------------------------------------------------------------ deck editor (phase 016)

    /**
     * Answer to SearchCards: one printing per card name; more = Forge found more than were sent; total = all matches.
     * suggested = whom the suggestions are about if SearchCards.suggestFor was set, else null.
     */
    record CardSearch(int searchId, int offset, List<DraftCard> cards, boolean more, int total, Suggested suggested)
            implements ServerMessage {}

    /**
     * Phase 079. commanders = the deck's commanders Forge has data for; withoutData = those it has none for. With no
     * name in commanders the cards are the ones often played in the colours of withoutData. sources (phase 083) =
     * addresses of the edhrec.com pages the data comes from; empty = all of it is Forge's.
     */
    record Suggested(List<String> commanders, List<String> withoutData, List<String> sources) {}

    /** Forge's names of the formats a deck can be checked against. */
    record DeckFormats(List<String> formats) implements ServerMessage {}

    /** Answer to CheckDeck. problems = Forge's own texts; format null = only card names were checked. */
    record DeckCheck(
            int checkId,
            String format,
            boolean legal,
            int mainCount,
            int sideboardCount,
            List<String> unknownCards,
            List<String> problems)
            implements ServerMessage {}

    // ------------------------------------------------------------------ deck list format filter (phase 024)

    /**
     * formats = names from DeckFormats in which Forge finds no problem with the deck, in Forge's order; colors =
     * letters of WUBRG of the deck as Forge's deck lists show them, "" = colourless (phase 035). Why the deck is not
     * legal elsewhere (phase 038): unknownCards = names Forge does not know; problems = what fails in every format
     * (unreadable list, deck size, copies, sideboard); formatProblems = Forge's text per format whose own rules fail.
     * analysis = Forge's statistics of the cards it knows, null for an unreadable list; bracket = null without a
     * commander (phase 075).
     */
    record LegalFormats(
            String id,
            List<String> formats,
            String colors,
            List<String> unknownCards,
            List<String> problems,
            List<FormatProblem> formatProblems,
            DeckAnalysis analysis,
            DeckBracket bracket) {}

    /** Forge's reason why a deck is not legal in one format, e.g. the banned cards it contains (phase 038). */
    record FormatProblem(String format, String problem) {}

    /** Answer to CheckDeckFormats, one entry per deck in the order asked. */
    record DeckLegality(List<LegalFormats> decks) implements ServerMessage {}

    // ------------------------------------------------------------------ Forge's preconstructed decks (phase 033)

    /**
     * One of Forge's preconstructed decks. id = "quest:" or "commander:" plus Forge's deck name; source = "quest" or
     * "commander"; set, setName and year from Forge's edition of the deck (null when Forge knows none); colors =
     * letters of WUBRG as Forge's deck lists show them; formats = as in LegalFormats; description = Forge's text or
     * null; cards = cards in the deck as played (a commander counts as a main deck card); commanders = names of the cards in
     * the Commander section, empty without one (phase 086).
     */
    record Precon(
            String id,
            String name,
            String source,
            String kind,
            String set,
            String setName,
            Integer year,
            String colors,
            List<String> formats,
            String description,
            int cards,
            boolean commander,
            List<String> commanders) {}

    /** Answer to GetPrecons: all of Forge's preconstructed decks, sorted by name. */
    record Precons(List<Precon> decks) implements ServerMessage {}

    /** Answer to GetPreconDeck: deck = plain text list as in SetDeck, null when the id is unknown. */
    record PreconDeck(String id, String deck) implements ServerMessage {}

    // ------------------------------------------------------------------ cards of a deck (phase 041)

    /** One looked-up name: name as asked, card = the printing Forge loads for it, null when Forge does not know it. */
    record FoundCard(String name, DraftCard card) {}

    /** Answer to LookupCards: one entry per distinct name, in the order asked. */
    record CardLookup(List<FoundCard> cards) implements ServerMessage {}

    /**
     * Answer to LoadDeckLink (phase 075): link as asked; name and deck (a text list as in SetDeck), or both null and
     * problem = why it did not work.
     */
    record DeckFromLink(String link, String name, String deck, String problem) implements ServerMessage {}

    // ------------------------------------------------------------------ puzzles (phase 053)

    /** Answer to GetPuzzles: Forge's puzzles, sorted by name. */
    record Puzzles(List<PuzzleInfo> puzzles) implements ServerMessage {}

    // ------------------------------------------------------------------ test scenarios (phase 066)

    /** Answer to GetScenarios: the two-player scenarios of the folder, sorted by name. */
    record Scenarios(List<ScenarioInfo> scenarios) implements ServerMessage {}
}
