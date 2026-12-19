package forgetable.gateway.protocol;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.DeserializationFeature;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.SerializationFeature;

/**
 * The one place where protocol JSON is read and written. Strict on input: unknown fields,
 * missing fields and null for numbers/booleans are errors.
 */
public final class ProtocolJson {

    private static final ObjectMapper MAPPER = new ObjectMapper()
            .enable(DeserializationFeature.FAIL_ON_UNKNOWN_PROPERTIES)
            .enable(DeserializationFeature.FAIL_ON_MISSING_CREATOR_PROPERTIES)
            .enable(DeserializationFeature.FAIL_ON_NULL_FOR_PRIMITIVES)
            .disable(SerializationFeature.FAIL_ON_EMPTY_BEANS);

    private ProtocolJson() {}

    public static ObjectMapper mapper() {
        return MAPPER;
    }

    public static String write(ServerMessage message) {
        try {
            return MAPPER.writerFor(ServerMessage.class).writeValueAsString(message);
        } catch (JsonProcessingException e) {
            throw new IllegalStateException(
                    "Cannot serialize " + message.getClass().getSimpleName(), e);
        }
    }

    /** Throws JsonProcessingException with a readable message if the text is not a valid client message. */
    public static ClientMessage readClient(String json) throws JsonProcessingException {
        return MAPPER.readValue(json, ClientMessage.class);
    }
}
