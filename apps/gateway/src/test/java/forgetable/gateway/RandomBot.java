package forgetable.gateway;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import java.util.ArrayList;
import java.util.Collections;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Random;
import java.util.Set;

/**
 * Plays one game through the JSON protocol by choosing at random among what Forge offers, to reach dialogs and
 * cards the scripted bots never see (phase 032). It plays badly on purpose and knows no rules. Everything that
 * looks wrong in the messages is noted in {@link #findings}.
 *
 * It uses TestClient only as the connection (autoPlay stays off) and reads the recorded messages itself.
 */
final class RandomBot {

    /** How the game ended. */
    enum End {
        WON_OR_LOST,
        /** Too many turns or actions: the bot concedes. Not an error. */
        TOO_LONG,
        STALLED,
        /** Forge answers, but the same step never ends, whatever the bot tries. */
        STUCK
    }

    private static final long QUIET_MS = 50;
    /** No answer to an action for this long: Forge ignored it, so try something else. */
    private static final long IGNORED_MS = 1500;
    /** Nothing at all for this long, whatever the bot tried: the game hangs. The AI may think for some seconds. */
    private static final long STALL_MS = 30_000;

    private static final int MAX_TURNS = 40;
    private static final int MAX_ACTIONS = 4000;
    /** Actions within one step of a turn before the bot only presses buttons, so it cannot toggle forever. */
    private static final int MAX_ACTIONS_PER_STEP = 60;

    private final TestClient client;
    private final Random random;

    /** Kind of problem -> first example. Counted once per kind, so that a list stays readable. */
    final Map<String, String> findings = new LinkedHashMap<>();
    /** How often each kind of question was answered, to see what the run has covered. */
    final Map<String, Integer> covered = new HashMap<>();

    final Set<String> cardsSeen = new LinkedHashSet<>();

    int turn;
    int actions;

    private int cursor;
    private JsonNode state;
    private JsonNode buttons;
    private JsonNode selection;
    private JsonNode prompt;
    private final Map<Integer, JsonNode> requests = new LinkedHashMap<>();
    private boolean due;
    private boolean over;
    private String step = "";
    private int actionsInStep;
    private final Set<Integer> triedInStep = new HashSet<>();

    RandomBot(TestClient client, long seed) {
        this.client = client;
        this.random = new Random(seed);
    }

    End play() throws InterruptedException {
        long lastMessage = System.nanoTime();
        long lastAction = lastMessage;
        boolean conceded = false;
        while (true) {
            if (readMessages()) {
                lastMessage = System.nanoTime();
            }
            if (over) {
                return conceded ? End.TOO_LONG : End.WON_OR_LOST;
            }
            long quiet = (System.nanoTime() - lastMessage) / 1_000_000;
            long sinceAction = (System.nanoTime() - lastAction) / 1_000_000;
            if (quiet > STALL_MS) {
                return End.STALLED;
            }
            if (actionsInStep > MAX_ACTIONS_PER_STEP * 4) {
                return End.STUCK;
            }
            if (!conceded && (turn > MAX_TURNS || actions > MAX_ACTIONS)) {
                conceded = true;
                client.send("{\"type\":\"action\",\"action\":{\"kind\":\"concede\"}}");
            }
            boolean ignored = quiet > IGNORED_MS && sinceAction > IGNORED_MS;
            if (quiet >= QUIET_MS && !conceded && (due || !requests.isEmpty() || ignored)) {
                due = false;
                act();
                lastAction = System.nanoTime();
            }
            Thread.sleep(5);
        }
    }

    // ------------------------------------------------------------------ reading

    private boolean readMessages() {
        List<JsonNode> fresh;
        synchronized (client.received) {
            fresh = new ArrayList<>(client.received.subList(cursor, client.received.size()));
            cursor = client.received.size();
        }
        boolean any = false;
        for (JsonNode m : fresh) {
            String type = m.path("type").asText();
            if ("_sent".equals(type)) {
                continue;
            }
            any = true;
            MessageChecks.check(m, this::found);
            switch (type) {
                case "state" -> {
                    state = m.path("state");
                    turn = state.path("turn").asInt();
                    MessageChecks.cardNames(state, cardsSeen);
                    String now = turn + state.path("phase").asText();
                    if (!now.equals(step)) {
                        step = now;
                        actionsInStep = 0;
                        triedInStep.clear();
                    }
                }
                case "buttons" -> {
                    buttons = m;
                    due = true;
                }
                case "selection" -> {
                    selection = m;
                    due = true;
                }
                case "prompt" -> prompt = m;
                case "request" -> requests.put(m.path("requestId").asInt(), m.path("request"));
                case "requestCancelled" -> requests.remove(m.path("requestId").asInt());
                case "gameOver" -> over = true;
                default -> {}
            }
        }
        return any;
    }

    private void found(String kind, String example) {
        findings.putIfAbsent(
                kind, "turn " + turn + ": " + (example.length() > 600 ? example.substring(0, 600) : example));
    }

    // ------------------------------------------------------------------ acting

    private void act() {
        if (!requests.isEmpty()) {
            int id = requests.keySet().iterator().next();
            JsonNode request = requests.remove(id);
            count("request " + request.path("kind").asText());
            client.send(reply(id, request));
            actions++;
            return;
        }
        if (buttons == null) {
            return;
        }
        boolean ok = buttons.path("okEnabled").asBoolean();
        boolean cancel = buttons.path("cancelEnabled").asBoolean();
        // Without a usable button (e.g. "choose one") a click is the only way on.
        JsonNode click = actionsInStep < MAX_ACTIONS_PER_STEP || !ok && !cancel ? nextClick(ok) : null;
        if (click == null && !ok && !cancel) {
            click = anyCard();
        }
        if (click == null && !ok && !cancel) {
            return; // the opponent's move
        }
        actions++;
        actionsInStep++;
        if (click != null) {
            client.send(click);
        } else if (buttons.path("question").asBoolean() && ok && cancel) {
            count("question");
            // Keep most opening hands: every mulligan makes the game shorter and shows less.
            boolean keep = "keep".equals(buttons.path("mulligan").asText());
            press(random.nextInt(10) < (keep ? 8 : 5));
        } else {
            press(ok && !(cancel && actionsInStep > MAX_ACTIONS_PER_STEP && random.nextBoolean()));
        }
    }

    private void press(boolean ok) {
        client.send("{\"type\":\"action\",\"action\":{\"kind\":\"" + (ok ? "ok" : "cancel") + "\"}}");
    }

    /** A card, player or stack item Forge offers right now, or null to press a button instead. */
    private JsonNode nextClick(boolean okEnabled) {
        if (selection == null || buttons.path("autoPay").asBoolean() && okEnabled) {
            return null; // pay with Auto
        }
        List<JsonNode> offered = new ArrayList<>();
        Set<String> chosen = new HashSet<>();
        selection
                .path("chosen")
                .forEach(c -> chosen.add(c.path("kind").asText() + c.path("id").asInt()));
        for (JsonNode t : selection.path("targets")) {
            if (!chosen.contains(t.path("kind").asText() + t.path("id").asInt())) {
                offered.add(click(t.path("kind").asText(), t.path("id").asInt()));
            }
        }
        for (JsonNode id : selection.path("cardIds")) {
            if (!chosen.contains("card" + id.asInt())) {
                offered.add(click("card", id.asInt()));
            }
        }
        if (!offered.isEmpty()) {
            count("selection");
            if (okEnabled && random.nextInt(10) < (chosen.isEmpty() ? 2 : 6)) {
                return null;
            }
            return offered.get(random.nextInt(offered.size()));
        }
        for (JsonNode id : selection.path("actionableIds")) {
            if (!triedInStep.contains(id.asInt())) {
                offered.add(click("card", id.asInt()));
            }
        }
        if (offered.isEmpty() && actionsInStep > MAX_ACTIONS_PER_STEP / 2) {
            // Forge keeps refusing OK, e.g. for a block with too few creatures: a second click takes it back.
            triedInStep.forEach(id -> offered.add(click("card", id)));
        }
        boolean priority = prompt != null && prompt.path("priority").asBoolean();
        if (offered.isEmpty() || okEnabled && random.nextInt(10) < (priority ? 1 : 3)) {
            return null;
        }
        JsonNode click = offered.get(random.nextInt(offered.size()));
        triedInStep.add(click.path("action").path("cardId").asInt());
        count(priority ? "play or activate" : "other click");
        return click;
    }

    /** No button and nothing offered: a hand card, e.g. to discard down to the hand size. */
    private JsonNode anyCard() {
        if (state == null || prompt == null) {
            return null;
        }
        for (JsonNode p : state.path("players")) {
            JsonNode hand = p.path("hand");
            if (p.path("id").asInt() == state.path("youId").asInt() && !hand.isEmpty() && selectionWanted()) {
                return click(
                        "card", hand.get(random.nextInt(hand.size())).path("id").asInt());
            }
        }
        return null;
    }

    private boolean selectionWanted() {
        return selection != null && selection.path("max").asInt() > 0;
    }

    private static JsonNode click(String kind, int id) {
        ObjectNode message = TestClient.JSON.createObjectNode().put("type", "action");
        ObjectNode action = message.putObject("action");
        switch (kind) {
            case "player" -> action.put("kind", "selectPlayer").put("playerId", id);
            case "card" -> action.put("kind", "selectCard").put("cardId", id);
            default -> action.put("kind", "selectStackItem").put("stackId", id);
        }
        return message;
    }

    // ------------------------------------------------------------------ answering questions

    private JsonNode reply(int requestId, JsonNode request) {
        ObjectNode reply =
                TestClient.JSON.createObjectNode().put("type", "reply").put("requestId", requestId);
        ObjectNode value = reply.putObject("value");
        switch (request.path("kind").asText()) {
            case "confirm" -> value.put("kind", "confirm").put("yes", random.nextInt(10) < 7);
            case "choose" -> indices(value, request, request.path("options").size(), true);
            case "order" -> indices(value, request, request.path("items").size(), false);
            case "arrange" -> {
                value.put("kind", "arrangement");
                ArrayNode top = value.putArray("top");
                ArrayNode bottom = value.putArray("bottom");
                boolean toTop = request.path("toTop").asBoolean();
                boolean toBottom = request.path("toBottom").asBoolean();
                for (int i : shuffled(request.path("cards").size())) {
                    (toTop && (!toBottom || random.nextBoolean()) ? top : bottom).add(i);
                }
            }
            case "input" -> {
                value.put("kind", "text");
                JsonNode suggestions = request.path("suggestions");
                if (!suggestions.isEmpty()) {
                    value.put(
                            "text",
                            suggestions.get(random.nextInt(suggestions.size())).asText());
                } else if (request.path("numeric").asBoolean()) {
                    value.put("text", String.valueOf(random.nextInt(4)));
                } else {
                    value.put("text", request.path("initial").asText(""));
                }
            }
            case "distribute" -> {
                value.put("kind", "amounts");
                JsonNode suggested = request.path("suggested");
                if (suggested.isArray()) {
                    value.set("amounts", suggested);
                } else {
                    ArrayNode amounts = value.putArray("amounts");
                    int targets = request.path("targets").size();
                    int total = request.path("total").asInt();
                    // One each where possible (Forge wants at least one per target), the rest to the first.
                    boolean each = total >= targets;
                    for (int i = 0; i < targets; i++) {
                        int rest = each ? total - targets : total;
                        amounts.add((each ? 1 : 0) + (i == 0 ? rest : 0));
                    }
                }
            }
            default -> throw new IllegalStateException("unexpected request " + request);
        }
        return reply;
    }

    private void indices(ObjectNode value, JsonNode request, int size, boolean mostlyTakeOne) {
        int min = Math.min(request.path("min").asInt(), size);
        int max = Math.max(min, Math.min(request.path("max").asInt(), size));
        if (mostlyTakeOne && min == 0 && max > 0 && random.nextInt(10) < 9) {
            min = 1; // "play this card?" and the like: rarely decline
        }
        int picks = min + random.nextInt(max - min + 1);
        value.put("kind", "indices");
        ArrayNode indices = value.putArray("indices");
        shuffled(size).subList(0, picks).forEach(indices::add);
    }

    private List<Integer> shuffled(int size) {
        List<Integer> all = new ArrayList<>();
        for (int i = 0; i < size; i++) {
            all.add(i);
        }
        Collections.shuffle(all, random);
        return all;
    }

    private void count(String what) {
        covered.merge(what, 1, Integer::sum);
    }
}
