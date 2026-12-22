package forgetable.gateway.server;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import io.javalin.Javalin;
import io.javalin.http.Context;
import java.io.IOException;
import java.nio.file.Path;
import java.util.List;
import java.util.Map;

/**
 * Settings and decks kept on the gateway (phase 065), over plain HTTP like the card images: decks with notes can be
 * larger than a WebSocket message may be.
 *
 * <pre>
 * POST /profile  {data}            -> 201 {code, revision}      a new profile
 * GET  /profile                    -> 200 {revision, data}
 * PUT  /profile  {revision, data}  -> 200 {revision}, or 409 {revision, data} if another browser saved in between
 * </pre>
 *
 * GET and PUT carry the code in the header "Authorization: Bearer CODE", not in the address, which ends up in logs.
 * Refusals are {error: "..."}.
 */
public final class ProfileRoutes {

    private static final String BEARER = "Bearer ";
    private static final ObjectMapper JSON = new ObjectMapper();

    private final ProfileStore store;
    private final int maxBytes;
    /** One limit for everybody together: a group of friends saves a few times a minute. */
    private final RateLimiter limiter;

    public ProfileRoutes(Path dir, int maxProfiles, int maxBytes, int requestsPerSecond, int burst) {
        this.store = new ProfileStore(dir, maxProfiles);
        this.maxBytes = maxBytes;
        this.limiter = new RateLimiter(requestsPerSecond, burst);
    }

    void register(Javalin app, List<String> allowedOrigins) {
        app.get("/profile", ctx -> {
            if (allowed(ctx)) {
                load(ctx);
            }
        });
        // Browsers name the page's origin on every POST and PUT: other websites cannot fill the disk.
        app.post("/profile", ctx -> {
            if (originAllowed(ctx, allowedOrigins) && allowed(ctx)) {
                create(ctx);
            }
        });
        app.put("/profile", ctx -> {
            if (originAllowed(ctx, allowedOrigins) && allowed(ctx)) {
                save(ctx);
            }
        });
    }

    private void load(Context ctx) throws IOException {
        ProfileStore.Profile profile = store.read(code(ctx));
        if (profile == null) {
            refuse(ctx, 404, "unknown_code");
        } else {
            answer(ctx, 200, Map.of("revision", profile.revision(), "data", profile.data()));
        }
    }

    private void create(Context ctx) throws IOException {
        JsonNode body = body(ctx);
        if (body == null) {
            return;
        }
        String code = store.create(body.get("data"));
        if (code == null) {
            refuse(ctx, 507, "too_many_profiles");
        } else {
            answer(ctx, 201, Map.of("code", code, "revision", 1));
        }
    }

    private void save(Context ctx) throws IOException {
        JsonNode body = body(ctx);
        if (body == null) {
            return;
        }
        ProfileStore.SaveResult result =
                store.save(code(ctx), body.path("revision").asInt(), body.get("data"));
        if (result == null) {
            refuse(ctx, 404, "unknown_code");
        } else if (result.saved()) {
            answer(ctx, 200, Map.of("revision", result.profile().revision()));
        } else {
            answer(
                    ctx,
                    409,
                    Map.of(
                            "revision",
                            result.profile().revision(),
                            "data",
                            result.profile().data()));
        }
    }

    /** The request's JSON if it is small enough and "data" is an object of texts; otherwise refuses it, null. */
    private JsonNode body(Context ctx) throws IOException {
        // One byte more than allowed is enough to know that it is too large, whatever Content-Length says.
        byte[] bytes = ctx.req().getInputStream().readNBytes(maxBytes + 1);
        if (bytes.length > maxBytes) {
            refuse(ctx, 413, "too_large");
            return null;
        }
        try {
            JsonNode body = JSON.readTree(bytes);
            if (body.path("data").isObject() && allTexts(body.get("data"))) {
                return body;
            }
        } catch (JsonProcessingException e) {
            // refused below
        }
        refuse(ctx, 400, "bad_request");
        return null;
    }

    private static boolean allTexts(JsonNode data) {
        for (JsonNode value : data) {
            if (!value.isTextual()) {
                return false;
            }
        }
        return true;
    }

    private static String code(Context ctx) {
        String header = ctx.header("Authorization");
        return header != null && header.startsWith(BEARER) ? header.substring(BEARER.length()) : "";
    }

    private static boolean originAllowed(Context ctx, List<String> allowedOrigins) {
        String origin = ctx.header("Origin");
        if (origin != null && allowedOrigins.contains(origin)) {
            return true;
        }
        refuse(ctx, 403, "origin_not_allowed");
        return false;
    }

    private boolean allowed(Context ctx) {
        if (limiter.tryTake()) {
            return true;
        }
        refuse(ctx, 429, "rate_limited");
        return false;
    }

    private static void refuse(Context ctx, int status, String error) {
        answer(ctx, status, Map.of("error", error));
    }

    private static void answer(Context ctx, int status, Map<String, ?> body) {
        ctx.status(status);
        ctx.header("Cache-Control", "no-store");
        ctx.json(body);
    }
}
