package forgetable.gateway.protocol;

import com.fasterxml.jackson.annotation.JsonSubTypes;
import com.fasterxml.jackson.annotation.JsonTypeInfo;
import java.util.List;

/** Browser -> gateway. The JSON field "type" selects the variant. Mirrors ClientMessage in messages.ts. */
@JsonTypeInfo(use = JsonTypeInfo.Id.NAME, property = "type")
@JsonSubTypes({
    @JsonSubTypes.Type(value = ClientMessage.CreateRoom.class, name = "createRoom"),
    @JsonSubTypes.Type(value = ClientMessage.FillWithAi.class, name = "fillWithAi"),
    @JsonSubTypes.Type(value = ClientMessage.JoinRoom.class, name = "joinRoom"),
    @JsonSubTypes.Type(value = ClientMessage.WatchRoom.class, name = "watchRoom"),
    @JsonSubTypes.Type(value = ClientMessage.Resume.class, name = "resume"),
    @JsonSubTypes.Type(value = ClientMessage.SetDeck.class, name = "setDeck"),
    @JsonSubTypes.Type(value = ClientMessage.SetReady.class, name = "setReady"),
    @JsonSubTypes.Type(value = ClientMessage.SetCardBack.class, name = "setCardBack"),
    @JsonSubTypes.Type(value = ClientMessage.SetBackground.class, name = "setBackground"),
    @JsonSubTypes.Type(value = ClientMessage.LeaveRoom.class, name = "leaveRoom"),
    @JsonSubTypes.Type(value = ClientMessage.Action.class, name = "action"),
    @JsonSubTypes.Type(value = ClientMessage.Reply.class, name = "reply"),
    @JsonSubTypes.Type(value = ClientMessage.Ping.class, name = "ping"),
    @JsonSubTypes.Type(value = ClientMessage.GetDraftSets.class, name = "getDraftSets"),
    @JsonSubTypes.Type(value = ClientMessage.CreateDraft.class, name = "createDraft"),
    @JsonSubTypes.Type(value = ClientMessage.ConfigureDraft.class, name = "configureDraft"),
    @JsonSubTypes.Type(value = ClientMessage.JoinDraft.class, name = "joinDraft"),
    @JsonSubTypes.Type(value = ClientMessage.ResumeDraft.class, name = "resumeDraft"),
    @JsonSubTypes.Type(value = ClientMessage.LeaveDraft.class, name = "leaveDraft"),
    @JsonSubTypes.Type(value = ClientMessage.StartDraft.class, name = "startDraft"),
    @JsonSubTypes.Type(value = ClientMessage.DraftPickMessage.class, name = "draftPick"),
    @JsonSubTypes.Type(value = ClientMessage.HandToAi.class, name = "handToAi"),
    @JsonSubTypes.Type(value = ClientMessage.SubmitDraftDeck.class, name = "submitDraftDeck"),
    @JsonSubTypes.Type(value = ClientMessage.SuggestLands.class, name = "suggestLands"),
    @JsonSubTypes.Type(value = ClientMessage.SuggestDeck.class, name = "suggestDeck"),
    @JsonSubTypes.Type(value = ClientMessage.ChooseOpponent.class, name = "chooseOpponent"),
    @JsonSubTypes.Type(value = ClientMessage.ReplayDraft.class, name = "replayDraft"),
    @JsonSubTypes.Type(value = ClientMessage.SearchCards.class, name = "searchCards"),
    @JsonSubTypes.Type(value = ClientMessage.GetDeckFormats.class, name = "getDeckFormats"),
    @JsonSubTypes.Type(value = ClientMessage.CheckDeck.class, name = "checkDeck"),
    @JsonSubTypes.Type(value = ClientMessage.CheckDeckFormats.class, name = "checkDeckFormats"),
    @JsonSubTypes.Type(value = ClientMessage.GetPrecons.class, name = "getPrecons"),
    @JsonSubTypes.Type(value = ClientMessage.GetPreconDeck.class, name = "getPreconDeck"),
    @JsonSubTypes.Type(value = ClientMessage.LookupCards.class, name = "lookupCards"),
    @JsonSubTypes.Type(value = ClientMessage.LoadDeckLink.class, name = "loadDeckLink"),
    @JsonSubTypes.Type(value = ClientMessage.GetPuzzles.class, name = "getPuzzles"),
    @JsonSubTypes.Type(value = ClientMessage.StartPuzzle.class, name = "startPuzzle"),
    @JsonSubTypes.Type(value = ClientMessage.GetScenarios.class, name = "getScenarios"),
    @JsonSubTypes.Type(value = ClientMessage.StartScenario.class, name = "startScenario"),
})
public sealed interface ClientMessage {

    /**
     * opponent is "human" or "ai"; aiDeck (plain text list) null = gateway default (FT_AI_DECK);
     * aiLevel is "normal", "hard" or "hardest", null = Forge's default profile.
     */
    /**
     * mode: "constructed", "commander" (phase 039), "brawl" (phase 040), "oathbreaker" or "tinyLeaders" (phase 043);
     * null = constructed. seats (phase 050): 2 to 4, more than 2 only in Commander, Brawl and Oathbreaker; null = 2.
     * Against the AI every seat but the creator's is an AI player.
     */
    record CreateRoom(String playerName, String opponent, String aiDeck, String aiLevel, String mode, Integer seats)
            implements ClientMessage {}

    /** The room's creator fills every free seat with Forge's AI (phase 050); only in the lobby. */
    record FillWithAi() implements ClientMessage {}

    /** code is case-insensitive. */
    record JoinRoom(String code, String playerName) implements ClientMessage {}

    /** Watch a room without a seat (phase 051); code is case-insensitive. Leave with leaveRoom. */
    record WatchRoom(String code, String playerName) implements ClientMessage {}

    record Resume(String token) implements ClientMessage {}

    record SetDeck(String deck) implements ClientMessage {}

    record SetReady(boolean ready) implements ClientMessage {}

    /**
     * The design of this player's card backs (phase 045), shown to everyone at the table like sleeves. The gateway
     * checks only the shape of the id (Room.CARD_BACK); which designs exist is up to the client.
     */
    record SetCardBack(String cardBack) implements ClientMessage {}

    /**
     * This player's table background (phase 047), drawn on their half for everyone. Like the card back, only the
     * shape of the ids is checked (Room.CARD_BACK).
     */
    record SetBackground(String style, String motif) implements ClientMessage {}

    record LeaveRoom() implements ClientMessage {}

    record Action(ClientAction action) implements ClientMessage {}

    record Reply(int requestId, ReplyValue value) implements ClientMessage {}

    record Ping() implements ClientMessage {}

    // ------------------------------------------------------------------ booster draft (phase 010)

    record GetDraftSets() implements ClientMessage {}

    /**
     * setCode, seed (1-16 hex digits) and seats may be null = gateway default / random seed. setMode (phase 052)
     * "one" (setCode in every round, also for null), "perRound" (setCodes: one per round) or "random" (sets drawn
     * from the seed).
     */
    record CreateDraft(
            String playerName,
            String format,
            Integer bestOf,
            String setCode,
            String seed,
            Integer seats,
            String setMode,
            List<String> setCodes)
            implements ClientMessage {
        public CreateDraft(
                String playerName, String format, Integer bestOf, String setCode, String seed, Integer seats) {
            this(playerName, format, bestOf, setCode, seed, seats, null, null);
        }
    }

    /**
     * Host only, lobby only. seed null = new random seed (in "random" mode also new sets); keepSeed true = the pod
     * keeps its seed whatever seed says (the client is not told a random one). format "draft" or
     * "sealed", bestOf 1 or 3; setMode and setCodes as in CreateDraft, or setMode "cube"
     * with cube = the cube to deal (null = keep the current one). theme: for "random", the id of a theme from
     * draftSets, null = all sets.
     */
    record ConfigureDraft(
            String format,
            int bestOf,
            String setCode,
            String seed,
            int seats,
            String setMode,
            List<String> setCodes,
            CubeChoice cube,
            String theme,
            boolean keepSeed)
            implements ClientMessage {
        public ConfigureDraft(
                String format,
                int bestOf,
                String setCode,
                String seed,
                int seats,
                String setMode,
                List<String> setCodes,
                CubeChoice cube) {
            this(format, bestOf, setCode, seed, seats, setMode, setCodes, cube, null, false);
        }

        public ConfigureDraft(
                String format,
                int bestOf,
                String setCode,
                String seed,
                int seats,
                String setMode,
                List<String> setCodes,
                CubeChoice cube,
                String theme) {
            this(format, bestOf, setCode, seed, seats, setMode, setCodes, cube, theme, false);
        }

        public ConfigureDraft(String format, int bestOf, String setCode, String seed, int seats) {
            this(format, bestOf, setCode, seed, seats, "one", null, null, null, false);
        }
    }

    record JoinDraft(String code, String playerName) implements ClientMessage {}

    record ResumeDraft(String token) implements ClientMessage {}

    record LeaveDraft() implements ClientMessage {}

    record StartDraft() implements ClientMessage {}

    /** JSON type "draftPick" (the name DraftPick is taken by the pick log entry). */
    record DraftPickMessage(int step, int index) implements ClientMessage {}

    record HandToAi(int seat) implements ClientMessage {}

    /** main = indices into the pool, lands = basic lands in WUBRG order (5 numbers). */
    record SubmitDraftDeck(List<Integer> main, List<Integer> lands) implements ClientMessage {}

    /** Which basic lands fit these pool cards? main = indices into the pool. Answered with SuggestedLands. */
    record SuggestLands(List<Integer> main) implements ClientMessage {}

    /** Which deck would Forge's AI build from my pool? Answered with SuggestedDeck. */
    record SuggestDeck() implements ClientMessage {}

    /** seat null = no opponent chosen. */
    record ChooseOpponent(Integer seat) implements ClientMessage {}

    /** Replay a downloaded pick log (phase 015); answered with draftReplay. Needs no room or draft seat. */
    record ReplayDraft(DraftLog log) implements ClientMessage {}

    // ------------------------------------------------------------------ deck editor (phase 016)

    /**
     * colors = letters of WUBRG and C ("" = all); format null = all cards. offset, limit (protocol 64): which part of
     * the matches to send; limit is capped by Config.cardSearchLimit, 0 = that cap. suggestFor (phase 079): only cards
     * often played with this deck's commander, the most played ones first; null = all cards. germanNames (protocol 79):
     * also find cards by their German name. Answered with CardSearch.
     */
    record SearchCards(
            int searchId,
            String query,
            String colors,
            String format,
            int offset,
            int limit,
            SuggestFor suggestFor,
            boolean germanNames)
            implements ClientMessage {}

    /** commanders = names of the deck's commanders; inDeck = names of its other cards, which are not suggested again. */
    record SuggestFor(List<String> commanders, List<String> inDeck) {}

    record GetDeckFormats() implements ClientMessage {}

    /** deck = plain text list as in SetDeck; format null = only check the card names. Answered with DeckCheck. */
    record CheckDeck(int checkId, String deck, String format) implements ClientMessage {}

    // ------------------------------------------------------------------ deck list format filter (phase 024)

    /** id = the client's own deck id, sent back unchanged; deck = plain text list as in SetDeck. */
    record DeckToCheck(String id, String deck) {}

    /** Asks in which formats each deck is legal. Answered with DeckLegality. */
    record CheckDeckFormats(List<DeckToCheck> decks) implements ClientMessage {}

    // ------------------------------------------------------------------ Forge's preconstructed decks (phase 033)

    /** Asks for the list of Forge's preconstructed decks. Answered with Precons. */
    record GetPrecons() implements ClientMessage {}

    /** id = a Precon id from Precons. Answered with PreconDeck. */
    record GetPreconDeck(String id) implements ClientMessage {}

    // ------------------------------------------------------------------ cards of a deck (phase 041)

    /** names = card names, e.g. a deck list's. Answered with CardLookup. */
    record LookupCards(List<String> names) implements ClientMessage {}

    /** Loads the deck behind a link to a deck site (phase 075). Answered with DeckFromLink. */
    record LoadDeckLink(String link) implements ClientMessage {}

    // ------------------------------------------------------------------ puzzles (phase 053)

    /** Answered with Puzzles. */
    record GetPuzzles() implements ClientMessage {}

    /**
     * Opens a room with Forge's puzzle puzzleId (an id from Puzzles, or "HowToPlay" for Forge's practice game) against Forge's AI and starts it at once;
     * answered like CreateRoom (Joined, Room, then the game).
     */
    record StartPuzzle(String playerName, String puzzleId) implements ClientMessage {}

    // ------------------------------------------------------------------ test scenarios (phases 059 and 066)

    /** Answered with Scenarios; only when Welcome says scenarios. */
    record GetScenarios() implements ClientMessage {}

    /**
     * Opens a room with a test scenario against Forge's AI and starts it at once; answered like StartPuzzle.
     * scenario = a name from Scenarios, null = the one Welcome names.
     */
    record StartScenario(String playerName, String scenario) implements ClientMessage {}
}
