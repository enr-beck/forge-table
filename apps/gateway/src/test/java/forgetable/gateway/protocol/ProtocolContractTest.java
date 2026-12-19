package forgetable.gateway.protocol;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.fasterxml.jackson.annotation.JsonSubTypes;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.HashSet;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.junit.jupiter.api.Test;

/**
 * Contract between packages/protocol (TypeScript) and this Java package.
 * The TS side writes typed example messages to packages/protocol/fixtures/*.json.
 * Every example must read into the Java records (strictly) and write back to the same JSON,
 * and both sides must know the same message types and kinds.
 */
class ProtocolContractTest {

    private static final Path PROTOCOL = Path.of("../../packages/protocol");
    private final ObjectMapper mapper = ProtocolJson.mapper();

    @Test
    void protocolVersionMatchesTypeScript() throws Exception {
        Matcher m = Pattern.compile("PROTOCOL_VERSION\\s*=\\s*(\\d+)")
                .matcher(Files.readString(PROTOCOL.resolve("src/version.ts")));
        assertTrue(m.find(), "PROTOCOL_VERSION not found in version.ts");
        assertEquals(ProtocolVersion.VALUE, Integer.parseInt(m.group(1)));
    }

    @Test
    void serverFixturesRoundTrip() throws Exception {
        JsonNode fixtures = mapper.readTree(
                PROTOCOL.resolve("fixtures/server-messages.json").toFile());
        Set<String> seen = new HashSet<>();
        for (JsonNode fixture : fixtures) {
            ServerMessage message = mapper.treeToValue(fixture, ServerMessage.class);
            JsonNode back = mapper.readTree(ProtocolJson.write(message));
            assertEquals(fixture, back, "round trip of " + fixture);
            seen.add(fixture.get("type").asText());
        }
        assertEquals(typeNames(ServerMessage.class), seen, "server message types in fixtures vs Java");
    }

    @Test
    void clientFixturesRoundTrip() throws Exception {
        JsonNode fixtures = mapper.readTree(
                PROTOCOL.resolve("fixtures/client-messages.json").toFile());
        Set<String> seen = new HashSet<>();
        for (JsonNode fixture : fixtures) {
            ClientMessage message = ProtocolJson.readClient(fixture.toString());
            JsonNode back =
                    mapper.readTree(mapper.writerFor(ClientMessage.class).writeValueAsString(message));
            assertEquals(fixture, back, "round trip of " + fixture);
            seen.add(fixture.get("type").asText());
        }
        assertEquals(typeNames(ClientMessage.class), seen, "client message types in fixtures vs Java");
    }

    @Test
    void kindListsMatchTypeScript() throws Exception {
        String ts = Files.readString(PROTOCOL.resolve("src/messages.ts"));
        assertEquals(tsList(ts, "REQUEST_KINDS"), typeNames(RequestPayload.class));
        assertEquals(tsList(ts, "REPLY_KINDS"), typeNames(ReplyValue.class));
        assertEquals(tsList(ts, "ACTION_KINDS"), typeNames(ClientAction.class));
        assertEquals(tsList(ts, "SERVER_MESSAGE_TYPES"), typeNames(ServerMessage.class));
        assertEquals(tsList(ts, "CLIENT_MESSAGE_TYPES"), typeNames(ClientMessage.class));
    }

    @Test
    void rejectsUnknownAndMissingFields() {
        assertThrowsJson("{\"type\":\"ping\",\"extra\":1}");
        assertThrowsJson("{\"type\":\"reply\",\"requestId\":1}");
        assertThrowsJson("{\"type\":\"nope\"}");
    }

    private static void assertThrowsJson(String json) {
        try {
            ProtocolJson.readClient(json);
        } catch (Exception expected) {
            return;
        }
        throw new AssertionError("expected rejection of " + json);
    }

    /** The JSON names declared in @JsonSubTypes on a protocol interface. */
    private static Set<String> typeNames(Class<?> type) {
        Set<String> names = new HashSet<>();
        for (JsonSubTypes.Type t : type.getAnnotation(JsonSubTypes.class).value()) {
            names.add(t.name());
        }
        return names;
    }

    /** Reads `export const NAME = ["a", "b"] as const;` from the TS source. */
    private static Set<String> tsList(String ts, String name) {
        Matcher m = Pattern.compile("export const " + name + " = \\[(.*?)\\] as const", Pattern.DOTALL)
                .matcher(ts);
        assertTrue(m.find(), name + " not found in messages.ts");
        Set<String> out = new HashSet<>();
        Matcher item = Pattern.compile("\"([^\"]+)\"").matcher(m.group(1));
        while (item.find()) {
            out.add(item.group(1));
        }
        return out;
    }
}
