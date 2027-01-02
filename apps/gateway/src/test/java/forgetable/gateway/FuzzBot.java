package forgetable.gateway;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import forge.gui.FThreads;
import forgetable.gateway.server.ForgeAccess;
import forgetable.gateway.server.GatewayServer;
import java.time.Duration;
import java.util.ArrayList;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Random;
import java.util.TreeMap;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;

/**
 * A seeded random player for one seat (phase 037). It reads what a TestClient (autoPlay off) receives and, whenever
 * Forge waits for it, picks one of the options the gateway offers at random: an enabled button, a card or player the
 * selection lists, a stack item offered as a target, floating mana while paying, or an answer to a request that keeps
 * the limits the request states. It never works out what is legal itself (CLAUDE.md section 1). Every state it gets
 * must keep hidden cards hidden (no name or text of a hidden card); a game with such a state fails.
 *
 * <p><b>When it acts.</b> Only when Forge waits for this player: an open request, or a prompt shown since the bot's
 * last action that has something to answer (an enabled button, or a selection with something to click). Forge's
 * "waiting for the opponent" display has neither, so it is no prompt. The display of one prompt is several messages
 * (prompt, buttons, selection, state) without an end marker. Silence alone does not say that it is complete, nor that
 * Forge is waiting: on a busy machine there may be a long pause between two of them, or after a click. So once the
 * gateway has sent nothing for {@code quiet}, the bot, which runs in the gateway's JVM, asks the seat whether Forge
 * really waits ({@link ForgeAccess#waitsForClick}) and lets everything sent so far arrive ({@link #allArrived}). Then
 * the game thread is parked and nothing else changes; the time only decides <i>when</i> it acts, never <i>what</i>
 * it sees.
 *
 * <p>Forge may ignore a click without sending anything (a card it cannot use after all). Then nothing would move:
 * after {@code ignoredClick} without any message the bot decides again on the same prompt, if Forge still waits there.
 *
 * <p>The same game seed and bot seed therefore give the same game ({@link FuzzRepeatTest}).
 */
final class FuzzBot {

    /**
     * Outcome of one game. kind: "gameOver", "turnLimit" or "boardLimit" (the bot conceded), "out" (lost while three or more played
     * on), or a failure (see {@link #failed}).
     */
    record Outcome(
            String kind, String detail, int turn, int decisions, Map<String, Integer> tally, List<String> problems) {

        boolean failed() {
            return !problems.isEmpty()
                    || !List.of("gameOver", "turnLimit", "boardLimit", "out").contains(kind);
        }
    }

    /**
     * One decision: where the bot was, what it saw and what it did. state = normalized, only if kept; draws = Forge's
     * random numbers drawn since the game started.
     */
    record Decision(int turn, String phase, String what, String choice, String state, long draws) {}

    /**
     * Weights of OK, Cancel and everything else together (cards, players, stack items, mana; shared evenly). OK
     * usually passes priority, so it needs weight or games hardly end. Cancel is never pressed at a priority prompt:
     * there it is "End Turn" (or Undo), and "End Turn" makes Forge pass by itself on its game thread while showing a
     * prompt whose Cancel stops it. That prompt comes while the game runs, so answering it would depend on timing and
     * the game would no longer repeat (FuzzRepeatTest failed once on GitHub, CI run 50504442975).
     */
    private static final int OK_WEIGHT = 5;

    private static final int CANCEL_WEIGHT = 1;
    private static final int OTHER_WEIGHT = 4;
    /** At most this many decisions in a row on the same prompt without any message from the gateway. */
    private static final int MAX_IGNORED = 20;

    /** How long one look at whether Forge waits may take; then the bot reads its messages and looks again. */
    private static final long LOOK_MILLIS = 200;
    /**
     * The bot pings this often, like the browser. Otherwise the gateway's heartbeat (45 s) closes the connection while
     * Forge works on a huge board, and the bot never hears how the game ended (nightly fuzz run of 2027-01-02).
     */
    static final Duration PING_EVERY = Duration.ofSeconds(10);
    /** Pause after a look that found Forge busy. */
    private static final long BUSY_PAUSE_MILLIS = 20;

    private final GatewayServer server;
    private final TestClient client;
    private final Random random;
    private final FuzzSettings settings;
    private final boolean keepStates;

    final List<Decision> decisions = new ArrayList<>();
    final List<String> problems = new ArrayList<>();
    /** Kinds of hidden-information problems already reported: once each, not in every state. */
    private final java.util.Set<String> hiddenInfoReported = new java.util.HashSet<>();

    private JsonNode state;
    private JsonNode buttons;
    private JsonNode selection;
    private JsonNode prompt;
    private final TreeMap<Integer, JsonNode> requests = new TreeMap<>();
    private JsonNode gameOver;
    /** When the room said "finished"; gameOver may come just after it (another thread sends it). 0 = not yet. */
    private long roomFinishedNanos;
    /** How long gameOver may come after the room has finished. */
    private static final long GAME_OVER_GRACE_NANOS = 5_000_000_000L;

    /** A prompt or buttons message arrived since the bot's last action. */
    private boolean displayDue;
    /** The bot clicked and has not received anything new since (the same state sent again is nothing new). */
    private boolean clickPending;
    /**
     * The bot clicked on a prompt and no prompt message came since. A question Forge asks inside that click (e.g.
     * "which half of this card?") may end with the same prompt still open and nothing new sent, as when the
     * choice is left empty: then the bot treats the answer like an ignored click.
     */
    private boolean clickSinceDisplay;

    /**
     * A notice was the only answer to the last click: Forge refused it. OK would be refused again, so the bot changes
     * something first if it can.
     */
    private boolean refused;

    /** What the last click on a prompt was, e.g. "card 12"; not repeated if Forge ignored it. */
    private String lastClick = "";

    /** How often Forge refused OK in the open block prompt, see {@link #nextBlockClick}. */
    int refusedBlocks;
    /** "attacker<blocker" pairs already tried in this round of {@link #nextBlockClick}. */
    private final java.util.Set<String> sentToBlock = new java.util.HashSet<>();

    private int ignoredInRow;
    /** Why the bot conceded ("turnLimit", "boardLimit"), null = it did not. */
    private String conceded;

    /** The gateway warned of a huge board: Forge may now be busy for long without a message (see FuzzSettings). */
    private boolean largeBoard;

    private int next;
    /** Messages read so far that say something about the game (not the bot's own, not pongs). */
    private int messagesRead;

    private int pingsSent;
    private long lastPingNanos = System.nanoTime();
    /** PING_EVERY; a test without a gateway sets less. */
    Duration pingEvery = PING_EVERY;

    private int pongsRead;
    /** Forge's random draws when the bot started (FuzzGame seeds right before); see Decision.draws. */
    private final long drawsAtStart = forge.util.MyRandom.callCount();

    private long lastMessageNanos = System.nanoTime();
    private long lastActionNanos = System.nanoTime();

    /** server: the gateway the client is connected to, in this JVM. */
    FuzzBot(GatewayServer server, TestClient client, long seed, FuzzSettings settings, boolean keepStates) {
        this.server = server;
        this.client = client;
        this.random = new Random(seed);
        this.settings = settings;
        this.keepStates = keepStates;
    }

    /** Plays until gameOver, a failure or the time limit. The game must have been started (setReady sent). */
    Outcome play() throws InterruptedException {
        long start = System.nanoTime();
        while (true) {
            drain();
            long now = System.nanoTime();
            if (now - lastPingNanos >= pingEvery.toNanos()) {
                ping();
            }
            if (gameOver != null) {
                return outcome(
                        conceded != null ? conceded : "gameOver",
                        "winner " + gameOver.path("winner").asText(null));
            }
            if (outOfAGameThatGoesOn()) {
                // With three or four players the game goes on without this player (phase 050): nothing left to do.
                return outcome(conceded != null ? conceded : "out", "out of the game, the others play on");
            }
            if (roomFinishedNanos != 0 && now - roomFinishedNanos > GAME_OVER_GRACE_NANOS) {
                return outcome("noGameOver", "the room finished without gameOver");
            }
            if (now - start > gameTime().toNanos()) {
                System.err.println(TestClient.gameThreadDump());
                return outcome("timeout", "no gameOver within " + gameTime() + " (game threads dumped)");
            }
            if (now - lastMessageNanos >= settings.quiet().toNanos() && act(now)) {
                continue;
            }
            if (now - Math.max(lastMessageNanos, lastActionNanos) > patience().toNanos()) {
                System.err.println(TestClient.gameThreadDump());
                return outcome(
                        "stall", "no message for " + patience() + " and nothing to answer (game threads dumped)");
            }
            Thread.sleep(5);
        }
    }

    /** How long Forge may send nothing before the game counts as stalled. */
    private Duration patience() {
        return largeBoard ? settings.largeBoardStall() : settings.stall();
    }

    /** A huge board gets its longer silence on top, or a warning late in the game would end as a timeout. */
    private Duration gameTime() {
        return largeBoard ? settings.gameTime().plus(settings.largeBoardStall()) : settings.gameTime();
    }

    private void ping() {
        lastPingNanos = System.nanoTime();
        pingsSent++;
        client.send("{\"type\":\"ping\"}");
    }

    // ------------------------------------------------------------------ reading

    void drain() {
        while (true) {
            JsonNode m;
            synchronized (client.received) {
                if (next >= client.received.size()) {
                    return;
                }
                m = client.received.get(next++);
            }
            String type = m.path("type").asText();
            if (type.equals("_sent")) {
                continue;
            }
            if (type.equals("pong")) {
                pongsRead++;
                continue;
            }
            messagesRead++;
            lastMessageNanos = System.nanoTime();
            // Forge ignores a click on a land that is already tapped, and the gateway then only repeats the state:
            // that is no answer, the old prompt is still open. The same goes for a notice: Forge says why it refused
            // the click, e.g. OK while a creature that must block does not (puzzle PC_072115).
            if (!type.equals("notice")
                    && (!type.equals("state") || !m.path("state").equals(state))) {
                clickPending = false;
            }
            switch (type) {
                case "state" -> {
                    state = m.path("state");
                    MessageChecks.hiddenCards(state, (what, detail) -> {
                        // "TO CHECK" (a library card with a name) may be right, e.g. a top card revealed to all.
                        if (!what.startsWith("TO CHECK") && hiddenInfoReported.add(what)) {
                            problems.add(what + ": " + detail);
                        }
                    });
                }
                case "notice" -> {
                    refused = clickPending;
                    if (refused && isBlockPrompt() && lastClick.equals("ok")) {
                        refusedBlocks++;
                        sentToBlock.clear();
                    }
                }
                case "buttons" -> {
                    refused = false;
                    buttons = m;
                    if (!isBlockPrompt()) {
                        refusedBlocks = 0;
                    }
                    displayDue = true;
                    clickSinceDisplay = false;
                }
                // Not a new display on its own: after a click Forge clears the selection before the next input
                // exists, and the old prompt would look open (phase 037). Every input sends prompt and buttons.
                case "selection" -> selection = m;
                case "prompt" -> {
                    refused = false;
                    prompt = m;
                    displayDue = true;
                    clickSinceDisplay = false;
                }
                case "request" -> requests.put(m.path("requestId").asInt(), m.path("request"));
                case "requestCancelled" -> requests.remove(m.path("requestId").asInt());
                case "boardLimit" -> largeBoard = true;
                case "gameOver" -> gameOver = m;
                case "room" -> {
                    if (roomFinishedNanos == 0 && m.path("phase").asText().equals("finished")) {
                        roomFinishedNanos = lastMessageNanos;
                    }
                }
                case "error" ->
                    problems.add("protocol error " + m.path("code").asText() + ": "
                            + m.path("text").asText());
                default -> {}
            }
        }
    }

    /** The winner of the game ("" = draw), null if this bot got no gameOver. */
    String gameOverWinner() {
        return gameOver == null ? null : gameOver.path("winner").asText("");
    }

    /** This player is out and more than two players were at the table, so the game may go on without it. */
    private boolean outOfAGameThatGoesOn() {
        if (state == null || state.path("players").size() <= 2) {
            return false;
        }
        for (JsonNode p : state.path("players")) {
            if (p.path("id").asInt() == state.path("youId").asInt()) {
                return p.path("out").asBoolean();
            }
        }
        return false;
    }

    // ------------------------------------------------------------------ deciding

    /**
     * Whether everything the gateway has sent this player so far had arrived already. Otherwise it is read now and the
     * bot has to look again. Two steps: Forge's GUI thread finishes what it still has to show (bounded, because a
     * question may be blocking that thread), then a ping: its pong comes after all messages sent before it.
     */
    private boolean allArrived() throws InterruptedException {
        int before = messagesRead;
        CountDownLatch shown = new CountDownLatch(1);
        FThreads.invokeInEdtLater(shown::countDown);
        shown.await(LOOK_MILLIS, TimeUnit.MILLISECONDS);
        ping();
        long giveUp = System.nanoTime() + settings.stall().toNanos();
        while (pongsRead < pingsSent && System.nanoTime() < giveUp) {
            drain();
            Thread.sleep(1);
        }
        return pongsRead == pingsSent && messagesRead == before;
    }

    /** Whether Forge waits for a click of this player (see the class comment). */
    private boolean forgeWaits() throws InterruptedException {
        String token = client.ofType("joined").get(0).path("token").asText();
        if (ForgeAccess.waitsForClick(server, token, LOOK_MILLIS)) {
            return true;
        }
        Thread.sleep(BUSY_PAUSE_MILLIS);
        return false;
    }

    /** One step if Forge waits for this player; returns whether the bot sent something. */
    private boolean act(long now) throws InterruptedException {
        if (state != null && state.path("gameOver").asBoolean()) {
            return false;
        }
        if (!requests.isEmpty()) {
            if (!allArrived()) {
                return false;
            }
            Map.Entry<Integer, JsonNode> first = requests.pollFirstEntry();
            answer(first.getKey(), first.getValue());
            return true;
        }
        int turnLimit =
                state != null && state.path("players").size() > 2 ? settings.commanderTurns() : settings.maxTurns();
        String limit = null;
        if (state != null && state.path("turn").asInt() > turnLimit) {
            limit = "turnLimit";
        } else if (state != null && largestBoard() > settings.maxPermanents()) {
            limit = "boardLimit";
        }
        if (limit != null && conceded == null) {
            conceded = limit;
            record(limit, "concede");
            send("{\"type\":\"action\",\"action\":{\"kind\":\"concede\"}}");
            return true;
        }
        boolean ignored =
                clickPending && now - lastActionNanos >= settings.ignoredClick().toNanos();
        if (!(displayDue || ignored) || !isPrompt() || !forgeWaits() || !allArrived()) {
            return false;
        }
        if (ignored && ++ignoredInRow > MAX_IGNORED) {
            problems.add("Forge ignored " + MAX_IGNORED + " clicks in a row on prompt "
                    + prompt.path("text").asText() + " / " + buttons);
            ignoredInRow = 0;
        } else if (!ignored) {
            ignoredInRow = 0;
        }
        displayDue = false;
        clickOnPrompt(ignored);
        return true;
    }

    /** The most permanents one player has. */
    private int largestBoard() {
        int most = 0;
        for (JsonNode p : state.path("players")) {
            most = Math.max(most, p.path("battlefield").size());
        }
        return most;
    }

    /** Whether the latest display asks this player for something. */
    private boolean isPrompt() {
        boolean priority = prompt != null && prompt.path("priority").asBoolean();
        boolean button = buttons != null
                && (buttons.path("okEnabled").asBoolean()
                        || (buttons.path("cancelEnabled").asBoolean() && !priority)); // see OK_WEIGHT
        return button || !promptChoices(false).isEmpty();
    }

    /** label -> message for everything but the buttons; withMana adds floating mana while paying. */
    Map<String, String> promptChoices(boolean withMana) {
        Map<String, String> out = new LinkedHashMap<>();
        if (selection != null) {
            for (String field : new String[] {"cardIds", "actionableIds"}) {
                for (JsonNode id : selection.path(field)) {
                    if (!goneWhilePaying(id.asInt())) {
                        out.put("card " + id.asInt(), action("selectCard", "cardId", id.asInt()));
                    }
                }
            }
            for (JsonNode t : selection.path("targets")) {
                int id = t.path("id").asInt();
                switch (t.path("kind").asText()) {
                    case "player" -> out.put("player " + id, action("selectPlayer", "playerId", id));
                    case "card" -> out.put("card " + id, action("selectCard", "cardId", id));
                    case "stack" -> out.put("stack " + id, action("selectStackItem", "stackId", id));
                    default -> problems.add("unknown target kind " + t);
                }
            }
        }
        // Forge's block prompt also takes a click on "another attacker to declare blockers for", and on a creature
        // that already blocks the chosen attacker, which takes that block back (InputBlock.onCardSelected); the
        // selection lists only the creatures that could block more. Without the attackers the bot could block one
        // attacker only, and a board on which several must be blocked (puzzle PC_072115) would never go on. Without
        // the blockers a lone blocker on an attacker with menace stayed there for good, every OK refused (nightly
        // fuzz run 2026-12-24); a person at the table just clicks it again.
        if (isBlockPrompt() && state != null) {
            for (JsonNode a : state.path("combat").path("attackers")) {
                int id = a.path("attackerId").asInt();
                out.putIfAbsent("card " + id, action("selectCard", "cardId", id));
                for (JsonNode b : a.path("blockerIds")) {
                    out.putIfAbsent("card " + b.asInt(), action("selectCard", "cardId", b.asInt()));
                }
            }
        }
        if (withMana && buttons != null && buttons.path("autoPay").asBoolean() && state != null) {
            for (JsonNode p : state.path("players")) {
                if (p.path("id").asInt() == state.path("youId").asInt()) {
                    p.path("manaPool").fields().forEachRemaining(e -> {
                        if (e.getValue().asInt() > 0) {
                            out.put(
                                    "mana " + e.getKey(),
                                    "{\"type\":\"action\",\"action\":{\"kind\":\"useMana\"," + "\"color\":\""
                                            + e.getKey() + "\"}}");
                        }
                    });
                }
            }
        }
        return out;
    }

    private void clickOnPrompt(boolean again) {
        Map<String, String> choices = promptChoices(true);
        List<String> others = new ArrayList<>(choices.keySet());
        if (again && !refused) {
            // Forge ignored it, e.g. white mana for a cost of {U}{U}: the same click would be ignored again.
            others.remove(lastClick);
        }
        boolean ok = buttons != null && buttons.path("okEnabled").asBoolean();
        boolean cancel = buttons != null && buttons.path("cancelEnabled").asBoolean();
        choices.put("ok", action("ok"));
        choices.put("cancel", action("cancel"));
        int okWeight = ok && !(again && refused && !others.isEmpty()) ? OK_WEIGHT : 0;
        boolean priority = prompt != null && prompt.path("priority").asBoolean();
        int cancelWeight = cancel && !priority ? CANCEL_WEIGHT : 0;
        if (okWeight + cancelWeight == 0 && others.isEmpty()) {
            others.addAll(promptChoices(true).keySet()); // the ignored click is all there is
        }
        int otherWeight = others.isEmpty() ? 0 : OTHER_WEIGHT;
        int roll = random.nextInt(okWeight + cancelWeight + otherWeight); // isPrompt(): at least one is > 0
        String planned = nextBlockClick();
        String label;
        if (planned != null && choices.containsKey(planned)) {
            label = planned;
        } else if (roll < okWeight) {
            label = "ok";
        } else if (roll < okWeight + cancelWeight) {
            label = "cancel";
        } else {
            label = others.get(random.nextInt(others.size()));
        }
        String what = (again ? "again: " : "") + prompt().replace('\n', ' ') + " " + buttonText();
        record(what, label);
        lastClick = label;
        clickPending = true;
        clickSinceDisplay = true;
        send(choices.get(label));
    }

    /**
     * While a cost is paid, Forge goes on listing tokens that were just sacrificed for mana (Etherium Cell, puzzle
     * PS_AER2). They are in no zone of the state any more, so a person cannot click them. Only while paying: in any
     * other prompt an id the state does not know is worth a red run.
     */
    private boolean goneWhilePaying(int cardId) {
        if (state == null || buttons == null || !buttons.path("autoPay").asBoolean()) {
            return false;
        }
        for (JsonNode player : state.path("players")) {
            for (JsonNode zone : player) {
                for (JsonNode card : zone) {
                    if (zone.isArray() && card.path("id").asInt(-1) == cardId) {
                        return false;
                    }
                }
            }
        }
        return true;
    }

    private boolean isBlockPrompt() {
        return buttons != null && buttons.path("block").asBoolean();
    }

    /**
     * After ten refused OKs in one block prompt the next ten follow a plan instead of chance: everybody blocks one
     * attacker, the next attacker after each refusal. "All creatures able to block it do so" (Shinen of Life's Roar,
     * puzzle PP13) needs just that, and random clicks hardly ever get there. Ten more follow the opposite plan,
     * {@link #spreadBlocks}, then chance has its turn again. Forge still decides what is a legal block. Null = click at
     * random.
     */
    String nextBlockClick() {
        JsonNode attackers = state == null ? null : state.path("combat").path("attackers");
        int plan = refusedBlocks / 10 % 3;
        if (!isBlockPrompt() || plan == 0 || attackers.isEmpty()) {
            return null;
        }
        if (plan == 2) {
            return spreadBlocks(attackers);
        }
        int target = attackers
                .get(refusedBlocks % attackers.size())
                .path("attackerId")
                .asInt();
        int chosen = selection.path("chosen").path(0).path("id").asInt(-1);
        java.util.Set<Integer> blocking = new java.util.HashSet<>();
        for (JsonNode a : attackers) {
            int id = a.path("attackerId").asInt();
            for (JsonNode b : a.path("blockerIds")) {
                if (id != target) { // take this block back: choose its attacker, then click the blocker
                    return "card " + (chosen == id ? b.asInt() : id);
                }
                blocking.add(b.asInt());
            }
        }
        if (chosen != target) {
            return "card " + target;
        }
        for (JsonNode c : selection.path("actionableIds")) {
            if (!blocking.contains(c.asInt()) && sentToBlock.add(target + "<" + c.asInt())) {
                return "card " + c.asInt();
            }
        }
        return "ok";
    }

    /**
     * One blocker for every attacker, as far as Forge lets them: "each creature must be blocked if able" (Joraga
     * Invocation, puzzle PC_072115). Each refusal starts with another attacker, so a creature that could block several
     * is not always used up by the same one.
     */
    private String spreadBlocks(JsonNode attackers) {
        int chosen = selection.path("chosen").path(0).path("id").asInt(-1);
        java.util.Set<Integer> blocking = new java.util.HashSet<>();
        for (JsonNode a : attackers) {
            int id = a.path("attackerId").asInt();
            JsonNode blockers = a.path("blockerIds");
            if (blockers.size() > 1) { // take the second one back, it is needed elsewhere
                return "card " + (chosen == id ? blockers.get(1).asInt() : id);
            }
            blockers.forEach(b -> blocking.add(b.asInt()));
        }
        for (int i = 0; i < attackers.size(); i++) {
            JsonNode a = attackers.get((refusedBlocks + i) % attackers.size());
            int id = a.path("attackerId").asInt();
            if (!a.path("blockerIds").isEmpty()) {
                continue;
            }
            for (JsonNode c : selection.path("actionableIds")) {
                String pair = id + "<" + c.asInt();
                if (blocking.contains(c.asInt()) || sentToBlock.contains(pair)) {
                    continue;
                }
                if (chosen != id) {
                    return "card " + id;
                }
                sentToBlock.add(pair);
                return "card " + c.asInt();
            }
        }
        return "ok";
    }

    private String prompt() {
        return prompt == null ? "" : prompt.path("text").asText();
    }

    private String buttonText() {
        if (buttons == null) {
            return "[]";
        }
        return "["
                + (buttons.path("okEnabled").asBoolean()
                        ? buttons.path("okLabel").asText()
                        : "-") + "|"
                + (buttons.path("cancelEnabled").asBoolean()
                        ? buttons.path("cancelLabel").asText()
                        : "-") + "]";
    }

    private void answer(int requestId, JsonNode request) {
        ObjectNode reply = TestClient.JSON.createObjectNode();
        reply.put("type", "reply");
        reply.put("requestId", requestId);
        ObjectNode value = reply.putObject("value");
        String kind = request.path("kind").asText();
        String choice;
        switch (kind) {
            case "confirm" -> {
                boolean yes = random.nextBoolean();
                value.put("kind", "confirm");
                value.put("yes", yes);
                choice = yes ? "yes" : "no";
            }
            case "choose" -> choice = indices(value, request.path("options").size(), request, false);
            case "order" -> choice = indices(value, request.path("items").size(), request, true);
            case "arrange" -> choice = arrange(value, request);
            case "input" -> choice = input(value, request);
            case "distribute" -> choice = distribute(value, request);
            case "sideboard" -> {
                // single games only: keep the deck
                value.put("kind", "indices");
                ArrayNode indices = value.putArray("indices");
                for (int i = 0; i < request.path("main").size(); i++) {
                    indices.add(i);
                }
                choice = "keep deck";
            }
            default -> {
                problems.add("unknown request kind " + kind);
                return;
            }
        }
        record(
                kind + ": " + request.path("title").asText("") + " "
                        + request.path("text").asText(""),
                choice);
        send(reply.toString());
        clickPending = clickSinceDisplay; // see clickSinceDisplay
    }

    /** Between min and max distinct indices (never more than there are), in random order. */
    private String indices(ObjectNode value, int size, JsonNode request, boolean ordered) {
        int min = Math.min(request.path("min").asInt(), size);
        int max = Math.min(request.path("max").asInt(), size);
        int count = max <= min ? min : min + random.nextInt(max - min + 1);
        List<Integer> all = new ArrayList<>();
        for (int i = 0; i < size; i++) {
            all.add(i);
        }
        Collections.shuffle(all, random);
        List<Integer> picked = all.subList(0, count);
        if (!ordered) {
            Collections.sort(picked);
        }
        value.put("kind", "indices");
        ArrayNode out = value.putArray("indices");
        picked.forEach(out::add);
        return picked.toString();
    }

    /** Each card to a place the request allows, both piles in random order. */
    private String arrange(ObjectNode value, JsonNode request) {
        boolean toTop = request.path("toTop").asBoolean();
        boolean toBottom = request.path("toBottom").asBoolean();
        List<Integer> order = new ArrayList<>();
        for (int i = 0; i < request.path("cards").size(); i++) {
            order.add(i);
        }
        Collections.shuffle(order, random);
        value.put("kind", "arrangement");
        ArrayNode top = value.putArray("top");
        ArrayNode bottom = value.putArray("bottom");
        for (int i : order) {
            boolean onTop = toTop && (!toBottom || random.nextBoolean());
            (onTop ? top : bottom).add(i);
        }
        return "top " + top + " bottom " + bottom;
    }

    /** One of the suggestions, otherwise the initial text; a number without either: 0 to 3. */
    private String input(ObjectNode value, JsonNode request) {
        value.put("kind", "text");
        JsonNode suggestions = request.path("suggestions");
        String text;
        if (suggestions.size() > 0) {
            text = suggestions.get(random.nextInt(suggestions.size())).asText();
        } else if (request.path("numeric").asBoolean()
                && request.path("initial").asText("").isBlank()) {
            // "Choose X" has the initial text "": sent back, Forge asks the same again, forever
            text = Integer.toString(random.nextInt(4));
        } else if (!request.path("initial").isNull() && !request.path("initial").isMissingNode()) {
            text = request.path("initial").asText();
        } else {
            text = null;
        }
        if (text == null) {
            value.putNull("text");
        } else {
            value.put("text", text);
        }
        return String.valueOf(text);
    }

    /**
     * Amounts that add up to total. With lethal (combat damage): targets in order get what kills them until a random
     * one gets the rest, as the request states. Without: the least the request names for each (phase 066), the
     * rest at random.
     */
    private String distribute(ObjectNode value, JsonNode request) {
        value.put("kind", "amounts");
        int total = request.path("total").asInt();
        int n = request.path("targets").size();
        if (request.path("maySkip").asBoolean() && random.nextInt(10) == 0) {
            value.putNull("amounts");
            return "skip";
        }
        int[] amounts = new int[n];
        JsonNode lethal = request.path("lethal");
        JsonNode suggested = request.path("suggested");
        if (suggested.size() == n && random.nextInt(3) == 0) {
            for (int i = 0; i < n; i++) {
                amounts[i] = suggested.get(i).asInt();
            }
        } else if (lethal.isArray()) {
            int last = random.nextInt(n);
            int left = total;
            int i = 0;
            for (; i < last && i < lethal.size() && left >= lethal.get(i).asInt(); i++) {
                amounts[i] = lethal.get(i).asInt();
                left -= amounts[i];
            }
            amounts[Math.min(i, n - 1)] += left;
        } else {
            int least = request.path("least").asInt();
            for (int i = 0; i < n; i++) {
                amounts[i] = least;
            }
            int left = total - least * n;
            for (; left > 0; left--) {
                amounts[random.nextInt(n)]++;
            }
        }
        ArrayNode out = value.putArray("amounts");
        for (int a : amounts) {
            out.add(a);
        }
        return out.toString();
    }

    // ------------------------------------------------------------------ helpers

    private static String action(String kind) {
        return "{\"type\":\"action\",\"action\":{\"kind\":\"" + kind + "\"}}";
    }

    private static String action(String kind, String field, int id) {
        return "{\"type\":\"action\",\"action\":{\"kind\":\"" + kind + "\",\"" + field + "\":" + id + "}}";
    }

    private void send(String json) {
        lastActionNanos = System.nanoTime();
        client.send(json);
    }

    private void record(String what, String choice) {
        int turn = state == null ? 0 : state.path("turn").asInt();
        String phase = state == null ? "" : state.path("phase").asText();
        long draws = forge.util.MyRandom.callCount() - drawsAtStart;
        decisions.add(
                new Decision(turn, phase, withoutAiName(what), choice, keepStates ? normalized(state) : null, draws));
    }

    /**
     * How often the bot did what, e.g. "ok", "card", "player", "request choose": the summary shows how much of the
     * game the bot reached.
     */
    private Map<String, Integer> tally() {
        Map<String, Integer> out = new TreeMap<>();
        for (Decision d : decisions) {
            String key = d.what().startsWith("again: ")
                    ? "ignored click"
                    : d.choice().split(" ")[0];
            int colon = d.what().indexOf(":");
            if (colon > 0 && REQUEST_KINDS.contains(d.what().substring(0, colon))) {
                key = "request " + d.what().substring(0, colon);
            }
            out.merge(key, 1, Integer::sum);
        }
        return out;
    }

    private static final List<String> REQUEST_KINDS =
            List.of("confirm", "choose", "order", "arrange", "input", "distribute", "sideboard");

    /** The text with the opponent's random name (e.g. "Judith (AI)") replaced by "AI". */
    private String withoutAiName(String text) {
        if (state == null) {
            return text;
        }
        for (JsonNode p : state.path("players")) {
            String name = p.path("name").asText();
            if (p.path("id").asInt() != state.path("youId").asInt() && !name.isEmpty()) {
                text = text.replace(name, "AI");
            }
        }
        return text;
    }

    private Outcome outcome(String kind, String detail) {
        int turn = state == null ? 0 : state.path("turn").asInt();
        return new Outcome(kind, detail, turn, decisions.size(), tally(), List.copyOf(problems));
    }

    /**
     * The state without what differs between two runs of the same game: stack item ids (one counter per JVM)
     * and the opponent's name (the AI gets a random name).
     */
    static String normalized(JsonNode state) {
        if (state == null) {
            return "null";
        }
        ObjectNode copy = state.deepCopy();
        int you = copy.path("youId").asInt();
        Map<Integer, Integer> stackIds = new TreeMap<>();
        for (JsonNode item : copy.path("stack")) {
            stackIds.put(item.path("id").asInt(), stackIds.size());
        }
        for (JsonNode p : copy.path("players")) {
            if (p.path("id").asInt() != you) {
                ((ObjectNode) p).put("name", "AI");
            }
        }
        for (JsonNode item : copy.path("stack")) {
            ((ObjectNode) item).put("id", stackIds.get(item.path("id").asInt()));
            for (JsonNode t : item.path("targets")) {
                if (t.path("kind").asText().equals("stack")) {
                    ((ObjectNode) t)
                            .put("id", stackIds.getOrDefault(t.path("id").asInt(), -1));
                }
            }
        }
        for (JsonNode y : copy.path("autoYields")) {
            ((ObjectNode) y).remove("id");
        }
        String text = copy.toString();
        for (JsonNode p : state.path("players")) {
            if (p.path("id").asInt() != you && !p.path("name").asText().isEmpty()) {
                text = text.replace(p.path("name").asText(), "AI"); // also in texts such as stack items
            }
        }
        return text;
    }
}
