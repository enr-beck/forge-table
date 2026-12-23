package forgetable.gateway;

import com.fasterxml.jackson.databind.JsonNode;
import java.util.Set;
import java.util.function.BiConsumer;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** What can be seen to be wrong in a single gateway message, whatever the game: used by {@link RandomBot}. */
final class MessageChecks {

    /** Placeholders, resource names and Java object names that should never reach a player. */
    private static final Pattern RAW_TEXT = Pattern.compile(
            "CARDNAME|NICKNAME|\\blbl[A-Z]\\w+|\\bforge\\.[a-z]+\\.\\w+|\\w+@[0-9a-f]{6,}|\\{\\d\\}(?=%)");

    private MessageChecks() {}

    static void check(JsonNode m, BiConsumer<String, String> found) {
        String type = m.path("type").asText();
        if ("error".equals(type)) {
            found.accept("protocol error " + m.path("code").asText(), m.toString());
        }
        if ("notice".equals(type) && "error".equals(m.path("level").asText())) {
            found.accept("error notice", m.toString());
        }
        rawText(type, m, found);
        if ("request".equals(type)) {
            request(m.path("request"), found);
        }
        if ("state".equals(type)) {
            hiddenInfo(m.path("state"), found);
        }
    }

    private static void rawText(String where, JsonNode node, BiConsumer<String, String> found) {
        if (node.isTextual()) {
            Matcher raw = RAW_TEXT.matcher(node.asText());
            if (raw.find()) {
                found.accept("raw text in " + where + ": " + raw.group().replaceAll("@.*", "@…"), node.asText());
            }
        } else if (node.isObject()) {
            node.fields().forEachRemaining(f -> rawText(where + "." + f.getKey(), f.getValue(), found));
        } else {
            node.forEach(n -> rawText(where, n, found));
        }
    }

    private static void request(JsonNode r, BiConsumer<String, String> found) {
        String kind = r.path("kind").asText();
        JsonNode options = r.path("order".equals(kind) ? "items" : "distribute".equals(kind) ? "targets" : "options");
        if (("choose".equals(kind) || "order".equals(kind))
                && options.size() < r.path("min").asInt()) {
            found.accept(kind + " without enough options", r.toString());
        }
        if ("choose".equals(kind) && options.isEmpty()) {
            found.accept("choose without options", r.toString());
        }
        for (JsonNode o : options) {
            if (o.path("label").asText().isBlank()) {
                found.accept(kind + " option without label", r.toString());
            }
        }
        // Combat damage has no text from Forge; the client writes its own.
        if (!"arrange".equals(kind)
                && !r.path("lethal").isArray()
                && r.path("text").asText().isBlank()
                && r.path("title").asText("").isBlank()) {
            found.accept(kind + " without any text", r.toString());
        }
    }

    private static void hiddenInfo(JsonNode state, BiConsumer<String, String> found) {
        int you = state.path("youId").asInt();
        for (JsonNode player : state.path("players")) {
            JsonNode hand = player.path("hand");
            if (player.path("id").asInt() != you) {
                // May be right (an effect that reveals the hand), so a person has to look at it.
                for (JsonNode card : hand) {
                    if (!card.path("hidden").asBoolean()) {
                        found.accept(
                                "TO CHECK opponent's hand card visible",
                                card.path("name").asText());
                    }
                }
            } else if (hand.size() != player.path("handSize").asInt()) {
                found.accept(
                        "own hand incomplete",
                        hand.size() + " of " + player.path("handSize").asInt());
            }
        }
        hiddenCards(state, found);
    }

    /** Hidden cards with details, library cards with a name ("TO CHECK": may be right); also used by FuzzBot. */
    static void hiddenCards(JsonNode node, BiConsumer<String, String> found) {
        if (node.isObject() && node.has("zone") && node.has("hidden")) {
            String wrongId = wrongCardId(node);
            if (wrongId != null) {
                found.accept(wrongId, node.toString());
            }
            if (node.path("hidden").asBoolean()) {
                for (String field : new String[] {"name", "manaCost", "typeLine", "text", "imageKey", "otherFace"}) {
                    if (!node.path(field).isNull() && !node.path(field).isMissingNode()) {
                        found.accept("hidden card with " + field, node.toString());
                    }
                }
            } else if ("library".equalsIgnoreCase(node.path("zone").asText())) {
                found.accept("TO CHECK library card visible", node.path("name").asText());
            }
        }
        node.forEach(n -> hiddenCards(n, found));
    }

    /**
     * What is wrong with a card's id, or null (phase 087): a card the viewer may not identify never has Forge's id, any
     * other card always has it. May not identify = hidden, or face down without its face in "otherFace".
     */
    static String wrongCardId(JsonNode card) {
        if (!card.has("zone") || !card.has("hidden")) {
            return null;
        }
        boolean unknown = card.path("hidden").asBoolean()
                || card.path("faceDown").asBoolean() && !card.path("otherFace").isObject();
        boolean substitute = card.path("id").asInt() < -1_000_000;
        if (unknown == substitute) {
            return null;
        }
        return unknown ? "hidden card with its real id" : "known card without its real id";
    }

    /** Names of all cards this state shows. */
    static void cardNames(JsonNode node, Set<String> out) {
        if (node.has("zone") && node.path("name").isTextual()) {
            out.add(node.path("name").asText());
        }
        node.forEach(n -> cardNames(n, out));
    }

    /** Every field of the protocol that holds a card's id, besides "id" of a card and of a reference to one. */
    private static final Set<String> CARD_ID_FIELDS = Set.of(
            "cardId",
            "sourceCardId",
            "sourceId",
            "attackerId",
            "attachedToId",
            "cardIds",
            "actionableIds",
            "autoTapIds",
            "blockerIds",
            "exiledCardIds");

    /** Whether this message has the card's id anywhere: in a field, or in a text as Forge writes it ("(57)", "(H57)"). */
    static boolean mentionsCard(JsonNode node, int cardId) {
        if (node.isTextual()) {
            return node.asText().matches("(?s).*\\(H?" + cardId + "\\).*");
        }
        boolean isCard = node.has("zone") || "card".equals(node.path("kind").asText());
        if (isCard && node.path("id").isInt() && node.path("id").asInt() == cardId) {
            return true;
        }
        for (String field : CARD_ID_FIELDS) {
            JsonNode value = node.path(field);
            if (value.isInt() && value.asInt() == cardId) {
                return true;
            }
            for (JsonNode id : value) {
                if (id.isInt() && id.asInt() == cardId) {
                    return true;
                }
            }
        }
        for (JsonNode child : node) {
            if (mentionsCard(child, cardId)) {
                return true;
            }
        }
        return false;
    }
}
