package forgetable.gateway.server;

import forgetable.gateway.Config;
import java.nio.file.Path;
import java.util.List;

/**
 * All limits the server needs, in one value. Production code builds it from the FT_ environment
 * variables ({@link #fromConfig()}); tests build their own, e.g. with a short reconnect grace period.
 * (A Java "record" is a small class whose fields are fixed at construction; Java writes the
 * constructor, getters such as maxRooms(), equals and toString for us.)
 * startState: null = normal games; otherwise every game starts from that Forge game-state file. scenarioGuide
 * (phase 058, dev.sh --scenario): the client starts that file at once and shows its guide at the table.
 */
public record GatewaySettings(
        List<String> allowedOrigins,
        int maxMessageBytes,
        int rateLimitPerSecond,
        int rateLimitBurst,
        int heartbeatTimeoutSeconds,
        int replyTimeoutSeconds,
        int reconnectGraceSeconds,
        int maxRooms,
        int roomIdleTimeoutSeconds,
        int roomFinishedTtlSeconds,
        int tipTimeoutMs,
        int gameThreadWaitSeconds,
        Path aiDeckPath,
        Path webDir,
        Path startState,
        boolean scenarioGuide) {

    /** Without a start state: every game starts normally (the usual case, and most tests). */
    public GatewaySettings(
            List<String> allowedOrigins,
            int maxMessageBytes,
            int rateLimitPerSecond,
            int rateLimitBurst,
            int heartbeatTimeoutSeconds,
            int replyTimeoutSeconds,
            int reconnectGraceSeconds,
            int maxRooms,
            int roomIdleTimeoutSeconds,
            int roomFinishedTtlSeconds,
            int tipTimeoutMs,
            int gameThreadWaitSeconds,
            Path aiDeckPath,
            Path webDir) {
        this(
                allowedOrigins,
                maxMessageBytes,
                rateLimitPerSecond,
                rateLimitBurst,
                heartbeatTimeoutSeconds,
                replyTimeoutSeconds,
                reconnectGraceSeconds,
                maxRooms,
                roomIdleTimeoutSeconds,
                roomFinishedTtlSeconds,
                tipTimeoutMs,
                gameThreadWaitSeconds,
                aiDeckPath,
                webDir,
                null,
                false);
    }

    /** The same settings, but every game starts from this Forge game-state file (see Config.startState). */
    public GatewaySettings withStartState(Path file) {
        return new GatewaySettings(
                allowedOrigins,
                maxMessageBytes,
                rateLimitPerSecond,
                rateLimitBurst,
                heartbeatTimeoutSeconds,
                replyTimeoutSeconds,
                reconnectGraceSeconds,
                maxRooms,
                roomIdleTimeoutSeconds,
                roomFinishedTtlSeconds,
                tipTimeoutMs,
                gameThreadWaitSeconds,
                aiDeckPath,
                webDir,
                file,
                false);
    }

    /** The same settings, with the scenario guide on (phase 058, see Config.scenarioGuide). */
    public GatewaySettings withScenarioGuide() {
        return new GatewaySettings(
                allowedOrigins,
                maxMessageBytes,
                rateLimitPerSecond,
                rateLimitBurst,
                heartbeatTimeoutSeconds,
                replyTimeoutSeconds,
                reconnectGraceSeconds,
                maxRooms,
                roomIdleTimeoutSeconds,
                roomFinishedTtlSeconds,
                tipTimeoutMs,
                gameThreadWaitSeconds,
                aiDeckPath,
                webDir,
                startState,
                true);
    }

    public static GatewaySettings fromConfig() {
        return new GatewaySettings(
                Config.allowedOrigins(),
                Config.maxMessageBytes(),
                Config.rateLimitPerSecond(),
                Config.rateLimitBurst(),
                Config.heartbeatTimeoutSeconds(),
                Config.replyTimeoutSeconds(),
                Config.reconnectGraceSeconds(),
                Config.maxRooms(),
                Config.roomIdleTimeoutSeconds(),
                Config.roomFinishedTtlSeconds(),
                Config.tipTimeoutMs(),
                Config.gameThreadWaitSeconds(),
                Config.aiDeckPath(),
                Config.webDir(),
                Config.startState(),
                Config.scenarioGuide());
    }
}
