package forgetable.gateway;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.WebSocket;
import java.time.Duration;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Map;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.CompletionStage;
import java.util.concurrent.TimeUnit;
import java.util.function.Predicate;

/**
 * A browser stand-in for tests: one WebSocket connection to the gateway that records every message.
 * With {@link #autoPlay} on it plays like a very passive human: it presses OK when OK is enabled,
 * otherwise Cancel, otherwise clicks its first hand card (e.g. to discard down to hand size), and
 * answers every question with its default. It never casts anything on purpose.
 */
final class TestClient implements WebSocket.Listener {

    static final String ORIGIN = "http://localhost:8080";
    static final ObjectMapper JSON = new ObjectMapper();

    final List<JsonNode> received = Collections.synchronizedList(new ArrayList<>());
    volatile boolean autoPlay;
    /**
     * Silence that means a hang. Measured 2026-12-18: longest gap between two messages in a vs-AI game
     * at most ~1.5 s (the bot's own wait after an ignored click included); 5 s leaves room for slower
     * CI runners. GameHarness prints the measured maximum as "MAXGAP" to stderr.
     */
    static final Duration STALL = Duration.ofSeconds(5);
    /**
     * With autoPlay: also play. Plays a hand card Forge marks as actionable, pays with Auto (OK),
     * attacks with every creature Forge offers. Decisions use only what Forge sent (selection).
     */
    volatile boolean playCards;
    /** With playCards: false = never attack, so this bot cannot win before the test has seen what it waits for. */
    volatile boolean attacks = true;
    /** With playCards: true = play only lands, so the spells stay in the hand for the test to use. */
    volatile boolean onlyLands;
    /**
     * Set = the first prompt whose text matches switches autoPlay off (and clears this), so a test can
     * act at exactly that prompt before the bot answers it; the test switches autoPlay on again.
     */
    volatile java.util.function.Predicate<String> holdAtPrompt;
    /** Like holdAtPrompt, for the first question of this kind (e.g. "distribute"): the test answers it. */
    volatile String holdAtRequest;
    /**
     * With playCards: an option whose label contains this text is chosen instead of the first one, e.g. to
     * cast a card face down. Null = always the first.
     */
    volatile String preferredOption;

    private volatile JsonNode lastSelection;
    private volatile JsonNode lastButtons;
    /** Set after a click, cleared by the next buttons; see nudgeIfIgnored. */
    private volatile boolean awaitingResponse;
    /** Active bot: buttons or selection changed, decide once the gateway has been quiet for QUIET. */
    private volatile boolean decisionDue;

    /**
     * Active bot: the last buttons are answered (OK, Cancel, a play or answerHeld); cleared by the next buttons. A
     * selection can arrive well before the buttons of Forge's next prompt. Deciding on it would press the old
     * buttons, and that click can answer the next prompt unseen (AiTipsTest, on busy machines only).
     */
    private volatile boolean buttonsAnswered;

    private volatile long lastActionNanos = System.nanoTime();
    /**
     * Active bot waits this long after the last message before it acts, like a person would. Acting
     * within microseconds can race Forge: inputs are shown on the GUI thread while clicks run on another
     * thread (Forge's own network server does the same); an instant Auto click once left a paid
     * InputPayMana waiting forever. Also lets a selection that follows the buttons arrive first.
     */
    static final Duration QUIET = Duration.ofMillis(50);

    private volatile long lastMessageNanos = System.nanoTime();
    /** Longest silence between two server messages while autoPlay was on (for choosing STALL). */
    volatile long maxGapNanos;

    private final java.util.Set<Integer> tried = new java.util.HashSet<>();
    private final java.util.Set<Integer> attackClicks = new java.util.HashSet<>();
    private int turnSeen = -1;

    private final StringBuilder partial = new StringBuilder();
    private volatile JsonNode lastState;
    private WebSocket ws;
    private final Object sendLock = new Object();

    static TestClient connect(int port) throws Exception {
        TestClient client = new TestClient();
        client.ws = HttpClient.newHttpClient()
                .newWebSocketBuilder()
                .header("Origin", ORIGIN)
                .buildAsync(URI.create("ws://127.0.0.1:" + port + "/ws"), client)
                .get(10, TimeUnit.SECONDS);
        client.await("welcome", m -> true, Duration.ofSeconds(10));
        return client;
    }

    // ------------------------------------------------------------------ sending

    void send(String json) {
        // Recorded as {"type":"_sent",...} so a transcript shows what the bot did between server messages.
        ObjectNode note = JSON.createObjectNode();
        note.put("type", "_sent");
        note.put("json", json);
        // The bot (message thread) and the test itself both send; Java's WebSocket allows only one send
        // at a time and otherwise fails with "Send pending".
        synchronized (sendLock) {
            received.add(note);
            finish(ws.sendText(json, true));
        }
    }

    void send(JsonNode message) {
        send(message.toString());
    }

    /** Sends a message built from alternating keys and values, e.g. msg("type", "setReady", "ready", true). */
    void msg(Object... keyValues) {
        ObjectNode node = JSON.createObjectNode();
        for (int i = 0; i < keyValues.length; i += 2) {
            String key = (String) keyValues[i];
            Object value = keyValues[i + 1];
            if (value == null) {
                node.putNull(key);
            } else if (value instanceof Boolean b) {
                node.put(key, b);
            } else if (value instanceof Integer n) {
                node.put(key, n);
            } else {
                node.put(key, value.toString());
            }
        }
        send(node);
    }

    void close() {
        finish(ws.sendClose(WebSocket.NORMAL_CLOSURE, "done"));
    }

    /** Waits for the send, but never forever: join() alone has no time limit and cannot be interrupted. */
    private static void finish(CompletableFuture<WebSocket> send) {
        send.orTimeout(10, TimeUnit.SECONDS).join();
    }

    /** Drops the connection without a goodbye, like a closed laptop lid. */
    void abort() {
        ws.abort();
    }

    /**
     * Switches autoPlay on again after a hold and also decides on the buttons that came while holding. Setting
     * autoPlay alone misses them: if Forge sent its next prompt before the test switched autoPlay on, the bot
     * waits for buttons that never come and the test stalls (AutoYieldTest, in full runs only, by timing).
     * Only for a held prompt the test did not answer itself; a late duplicate click is dropped by the gateway.
     */
    synchronized void resume() {
        autoPlay = true;
        if (lastButtons == null) {
            return;
        }
        if (playCards) {
            decisionDue = true; // see actWhenQuiet
        } else {
            onButtons(lastButtons);
        }
    }

    /**
     * Answers the held prompt with this message and switches autoPlay on again, until the next prompt matching
     * {@code nextHold}. For an active bot (playCards): it must not also decide from the display of the prompt just
     * answered, because that second click can reach Forge's next prompt (AiTipsTest, in full runs only, by
     * timing). If Forge ignores the answer, the bot decides by itself after a while (nudgeIfIgnored).
     */
    synchronized void answerHeld(String json, Predicate<String> nextHold) {
        decisionDue = false;
        buttonsAnswered = true;
        awaitingResponse = true;
        lastActionNanos = System.nanoTime();
        holdAtPrompt = nextHold;
        autoPlay = true;
        send(json);
    }

    // ------------------------------------------------------------------ waiting

    /** Waits until a message of this type matching the condition has been received (any time so far). */
    JsonNode await(String type, Predicate<JsonNode> condition, Duration timeout) throws InterruptedException {
        long until = System.nanoTime() + timeout.toNanos();
        while (System.nanoTime() < until) {
            synchronized (received) {
                for (JsonNode m : received) {
                    if (type.equals(m.path("type").asText()) && condition.test(m)) {
                        return m;
                    }
                }
            }
            Thread.sleep(10);
            actWhenQuiet();
            nudgeIfIgnored();
            if (autoPlay && System.nanoTime() - lastMessageNanos > STALL.toNanos()) {
                System.err.println(gameThreadDump());
                throw new AssertionError("stalled: no message from the gateway for " + STALL + " while waiting for '"
                        + type + "' (game threads dumped to stderr); last: " + tail());
            }
        }
        throw new AssertionError("no '" + type + "' message within " + timeout + "; last: " + tail());
    }

    /** Stacks of Forge's game threads and the seat action threads (same JVM), to see where a game hangs. */
    static String gameThreadDump() {
        StringBuilder out = new StringBuilder("--- game threads ---\n");
        for (Map.Entry<Thread, StackTraceElement[]> e :
                Thread.getAllStackTraces().entrySet()) {
            String name = e.getKey().getName();
            if (name.startsWith("Game-") || name.startsWith("seat-actions")) {
                out.append(name).append(" (").append(e.getKey().getState()).append(")\n");
                StackTraceElement[] frames = e.getValue();
                for (int i = 0; i < Math.min(frames.length, 25); i++) {
                    out.append("    at ").append(frames[i]).append("\n");
                }
            }
        }
        return out.toString();
    }

    /** The latest game state received (null before the first). */
    JsonNode lastState() {
        return lastState;
    }

    List<JsonNode> ofType(String type) {
        List<JsonNode> out = new ArrayList<>();
        synchronized (received) {
            for (JsonNode n : received) {
                if (type.equals(n.path("type").asText())) {
                    out.add(n);
                }
            }
        }
        return out;
    }

    String tail() {
        synchronized (received) {
            int from = Math.max(0, received.size() - 5);
            return received.subList(from, received.size()).toString();
        }
    }

    // ------------------------------------------------------------------ WebSocket listener

    @Override
    public CompletionStage<?> onText(WebSocket socket, CharSequence data, boolean last) {
        partial.append(data);
        if (last) {
            String text = partial.toString();
            partial.setLength(0);
            try {
                handle(JSON.readTree(text));
            } catch (Exception e) {
                throw new IllegalStateException(e);
            }
        }
        socket.request(1);
        return CompletableFuture.completedFuture(null);
    }

    /**
     * Forge may ignore a play click without sending anything (e.g. a card it cannot pay for after all).
     * Then nobody would move: decide again from the last buttons (the tried card is not clicked twice).
     */
    private void nudgeIfIgnored() {
        long quietSince = Math.max(lastMessageNanos, lastActionNanos);
        if (awaitingResponse && lastButtons != null && System.nanoTime() - quietSince > 1_500_000_000L) {
            synchronized (this) {
                awaitingResponse = false;
                decisionDue = true;
                lastActionNanos = System.nanoTime();
            }
        }
    }

    /** Active bot: one decision from the latest selection and buttons, once nothing arrived for QUIET. */
    private void actWhenQuiet() {
        if (!autoPlay || !playCards || !decisionDue || System.nanoTime() - lastMessageNanos < QUIET.toNanos()) {
            return;
        }
        synchronized (this) {
            if (!autoPlay || !decisionDue) {
                return; // a message came in between and held the bot
            }
            decisionDue = false;
            lastActionNanos = System.nanoTime();
            Integer target = opponentTarget();
            Integer attacker = target == null ? nextAttacker() : null;
            if (target != null) {
                awaitingResponse = true;
                send("{\"type\":\"action\",\"action\":{\"kind\":\"selectPlayer\",\"playerId\":" + target + "}}");
            } else if (attacker != null) {
                awaitingResponse = true;
                send("{\"type\":\"action\",\"action\":{\"kind\":\"selectCard\",\"cardId\":" + attacker + "}}");
            } else if (lastButtons != null) {
                onButtons(lastButtons);
            }
        }
    }

    private synchronized void handle(JsonNode msg) throws Exception {
        received.add(msg);
        long now = System.nanoTime();
        if (autoPlay) {
            maxGapNanos = Math.max(maxGapNanos, now - lastMessageNanos);
        }
        lastMessageNanos = now;
        String type = msg.path("type").asText();
        if ("buttons".equals(type)) {
            // A request after a play click (e.g. "Play land?") does not end the wait: Forge may
            // drop the play after it without sending new buttons.
            awaitingResponse = false;
            buttonsAnswered = false;
            lastButtons = msg;
        }
        if ("state".equals(type)) {
            lastState = msg.path("state");
        } else if ("selection".equals(type)) {
            lastSelection = msg;
        }
        java.util.function.Predicate<String> hold = holdAtPrompt;
        if ("prompt".equals(type) && hold != null && hold.test(msg.path("text").asText())) {
            holdAtPrompt = null;
            autoPlay = false;
        }
        if ("request".equals(type) && msg.path("request").path("kind").asText().equals(holdAtRequest)) {
            holdAtRequest = null;
            autoPlay = false;
        }
        if (!autoPlay) {
            return;
        }
        switch (type) {
            case "buttons", "selection" -> {
                if (playCards && buttonsAnswered) {
                    awaitingResponse = true; // only a selection so far: nudgeIfIgnored decides if no buttons follow
                } else if (playCards) {
                    decisionDue = true; // see actWhenQuiet
                } else if ("buttons".equals(type)) {
                    onButtons(msg);
                } else {
                    onPlayerChoice(msg);
                }
            }
            case "request" -> send(defaultReply(msg.path("requestId").asInt(), msg.path("request")));
            default -> {}
        }
    }

    private void onButtons(JsonNode msg) {
        Integer play = playCards ? nextPlay() : null;
        buttonsAnswered = play != null
                || msg.path("okEnabled").asBoolean()
                || msg.path("cancelEnabled").asBoolean();
        if (play != null) {
            awaitingResponse = true;
            send("{\"type\":\"action\",\"action\":{\"kind\":\"selectCard\",\"cardId\":" + play + "}}");
        } else if (msg.path("okEnabled").asBoolean()) {
            send("{\"type\":\"action\",\"action\":{\"kind\":\"ok\"}}");
        } else if (msg.path("cancelEnabled").asBoolean()) {
            send("{\"type\":\"action\",\"action\":{\"kind\":\"cancel\"}}");
        } else {
            Integer card = playCards ? offeredCard() : null;
            if (card == null) {
                card = firstOwnHandCard();
            }
            if (card != null) {
                send("{\"type\":\"action\",\"action\":{\"kind\":\"selectCard\",\"cardId\":" + card + "}}");
            }
        }
    }

    /**
     * Passive bot: a choice of players with no button to press, e.g. "who starts this game?" with more than two players
     * (phase 050; with two Forge asks a yes/no question instead). Clicks itself if offered, else the first player.
     */
    private void onPlayerChoice(JsonNode selection) {
        JsonNode buttons = lastButtons;
        JsonNode state = lastState;
        if (buttons == null
                || buttons.path("okEnabled").asBoolean()
                || buttons.path("cancelEnabled").asBoolean()
                || selection.path("chosen").size() > 0
                || selection.path("cardIds").size() > 0) {
            return;
        }
        Integer pick = null;
        for (JsonNode t : selection.path("targets")) {
            if ("player".equals(t.path("kind").asText())) {
                int id = t.path("id").asInt();
                if (pick == null || (state != null && id == state.path("youId").asInt())) {
                    pick = id;
                }
            }
        }
        if (pick != null) {
            send("{\"type\":\"action\",\"action\":{\"kind\":\"selectPlayer\",\"playerId\":" + pick + "}}");
        }
    }

    /** Active bot while targeting: the opponent, if Forge offers it as a target and nothing is chosen yet. */
    private Integer opponentTarget() {
        JsonNode state = lastState;
        JsonNode sel = lastSelection;
        if (state == null || sel == null || sel.path("chosen").size() > 0) {
            return null;
        }
        int you = state.path("youId").asInt();
        for (JsonNode t : sel.path("targets")) {
            if ("player".equals(t.path("kind").asText()) && t.path("id").asInt() != you) {
                return t.path("id").asInt();
            }
        }
        return null;
    }

    /** Active bot: an actionable own hand card not tried yet this turn. */
    private Integer nextPlay() {
        JsonNode state = lastState;
        JsonNode sel = lastSelection;
        if (state == null || sel == null) {
            return null;
        }
        resetOnNewTurn(state);
        java.util.Set<Integer> hand = new java.util.HashSet<>();
        int you = state.path("youId").asInt();
        for (JsonNode p : state.path("players")) {
            if (p.path("id").asInt() == you) {
                for (JsonNode c : p.path("hand")) {
                    if (!onlyLands || c.path("typeLine").asText().contains("Land")) {
                        hand.add(c.path("id").asInt());
                    }
                }
            }
        }
        for (JsonNode id : sel.path("actionableIds")) {
            if (hand.contains(id.asInt()) && tried.add(id.asInt())) {
                return id.asInt();
            }
        }
        return null;
    }

    private boolean declaringAttackers() {
        JsonNode state = lastState;
        return state != null
                && state.path("activePlayerId").asInt() == state.path("youId").asInt()
                && "COMBAT_DECLARE_ATTACKERS".equals(state.path("phase").asText());
    }

    /**
     * Own declare-attackers step: Forge (InputAttack) lists the creatures that may attack as actionable.
     * Returns one of them that was not clicked yet.
     */
    private Integer nextAttacker() {
        JsonNode state = lastState;
        JsonNode sel = lastSelection;
        if (!attacks || sel == null || !declaringAttackers()) {
            return null;
        }
        resetOnNewTurn(state);
        java.util.Set<Integer> mine = new java.util.HashSet<>();
        for (JsonNode p : state.path("players")) {
            if (p.path("id").asInt() == state.path("youId").asInt()) {
                p.path("battlefield").forEach(c -> mine.add(c.path("id").asInt()));
            }
        }
        for (JsonNode id : sel.path("actionableIds")) {
            if (mine.contains(id.asInt()) && attackClicks.add(id.asInt())) {
                return id.asInt();
            }
        }
        return null;
    }

    private void resetOnNewTurn(JsonNode state) {
        int turn = state.path("turn").asInt();
        if (turn != turnSeen) {
            turnSeen = turn;
            tried.clear();
            attackClicks.clear();
        }
    }

    /** Active bot: a card Forge offers for a choice, e.g. one from the opponent's hand for Duress. */
    private Integer offeredCard() {
        JsonNode sel = lastSelection;
        return sel == null || sel.path("cardIds").isEmpty()
                ? null
                : Integer.valueOf(sel.path("cardIds").get(0).asInt());
    }

    private Integer firstOwnHandCard() {
        JsonNode state = lastState;
        if (state == null) {
            return null;
        }
        int you = state.path("youId").asInt();
        for (JsonNode p : state.path("players")) {
            if (p.path("id").asInt() == you && p.path("hand").size() > 0) {
                return p.path("hand").get(0).path("id").asInt();
            }
        }
        return null;
    }

    /** Active bot: an optional choice (min 0) takes one option, so e.g. "Play land" goes ahead. */
    private JsonNode defaultReply(int requestId, JsonNode request) {
        ObjectNode reply = JSON.createObjectNode();
        reply.put("type", "reply");
        reply.put("requestId", requestId);
        ObjectNode value = reply.putObject("value");
        switch (request.path("kind").asText()) {
            case "confirm" -> {
                value.put("kind", "confirm");
                value.put("yes", request.path("defaultYes").asBoolean());
            }
            case "choose" -> {
                value.put("kind", "indices");
                ArrayNode idx = value.putArray("indices");
                int picks = request.path("min").asInt();
                if (playCards && picks == 0 && request.path("max").asInt() > 0) {
                    picks = 1;
                }
                int first = picks == 1 ? preferredIndex(request.path("options")) : 0;
                for (int i = 0; i < picks; i++) {
                    idx.add(first + i);
                }
            }
            case "order" -> {
                value.put("kind", "indices");
                ArrayNode idx = value.putArray("indices");
                for (int i = 0; i < request.path("max").asInt(); i++) {
                    idx.add(i);
                }
            }
            case "arrange" -> {
                // everything stays on top, in the same order (or goes to the bottom, if that is the only place)
                value.put("kind", "arrangement");
                ArrayNode top = value.putArray("top");
                ArrayNode bottom = value.putArray("bottom");
                for (int i = 0; i < request.path("cards").size(); i++) {
                    (request.path("toTop").asBoolean() ? top : bottom).add(i);
                }
            }
            case "input" -> {
                value.put("kind", "text");
                JsonNode initial = request.path("initial");
                if (initial.isNull()) {
                    value.putNull("text");
                } else {
                    value.put("text", initial.asText());
                }
            }
            case "distribute" -> {
                value.put("kind", "amounts");
                ArrayNode amounts = value.putArray("amounts");
                int targets = request.path("targets").size();
                for (int i = 0; i < targets; i++) {
                    amounts.add(i == 0 ? request.path("total").asInt() : 0);
                }
            }
            case "sideboard" -> {
                // keep the deck as it is: the indices of the main deck
                value.put("kind", "indices");
                ArrayNode indices = value.putArray("indices");
                for (int i = 0; i < request.path("main").size(); i++) {
                    indices.add(i);
                }
            }
            default -> throw new IllegalStateException("unknown request kind " + request);
        }
        return reply;
    }

    private int preferredIndex(JsonNode options) {
        for (int i = 0; preferredOption != null && i < options.size(); i++) {
            if (options.get(i).path("label").asText().contains(preferredOption)) {
                return i;
            }
        }
        return 0;
    }
}
