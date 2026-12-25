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
 * (phase 059, dev.sh --scenario): the client starts that file at once and shows its guide at the table. scenarioDir
 * (phase 066, dev.sh --scenarios): null = no list of scenarios to choose from; otherwise the folder with the files.
 */
public record GatewaySettings(
        List<String> allowedOrigins,
        int maxMessageBytes,
        int maxSendQueueBytes,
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
        int maxPermanents,
        int maxCounters,
        Path aiDeckPath,
        Path webDir,
        Path startState,
        boolean scenarioGuide,
        Path scenarioDir) {

    /** Without a start state and with the usual board limits: every game starts normally (the usual case, and most tests). */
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
                Config.maxSendQueueBytes(),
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
                Config.maxPermanents(),
                Config.maxCounters(),
                aiDeckPath,
                webDir,
                null,
                false,
                null);
    }

    /** The same settings, but every game starts from this Forge game-state file (see Config.startState). */
    public GatewaySettings withStartState(Path file) {
        return new GatewaySettings(
                allowedOrigins,
                maxMessageBytes,
                maxSendQueueBytes,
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
                maxPermanents,
                maxCounters,
                aiDeckPath,
                webDir,
                file,
                false,
                scenarioDir);
    }

    /** The same settings, with another board limit (see Config.maxPermanents). */
    public GatewaySettings withMaxPermanents(int limit) {
        return new GatewaySettings(
                allowedOrigins,
                maxMessageBytes,
                maxSendQueueBytes,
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
                limit,
                maxCounters,
                aiDeckPath,
                webDir,
                startState,
                scenarioGuide,
                scenarioDir);
    }

    /** The same settings, with another counter limit (see Config.maxCounters). */
    public GatewaySettings withMaxCounters(int limit) {
        return new GatewaySettings(
                allowedOrigins,
                maxMessageBytes,
                maxSendQueueBytes,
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
                maxPermanents,
                limit,
                aiDeckPath,
                webDir,
                startState,
                scenarioGuide,
                scenarioDir);
    }

    /** The same settings, with the scenario guide on (phase 059, see Config.scenarioGuide). */
    public GatewaySettings withScenarioGuide() {
        return new GatewaySettings(
                allowedOrigins,
                maxMessageBytes,
                maxSendQueueBytes,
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
                maxPermanents,
                maxCounters,
                aiDeckPath,
                webDir,
                startState,
                true,
                scenarioDir);
    }

    /** The same settings, with the scenarios of this folder to choose from (phase 066, see Config.scenarioDir). */
    public GatewaySettings withScenarioDir(Path dir) {
        return new GatewaySettings(
                allowedOrigins,
                maxMessageBytes,
                maxSendQueueBytes,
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
                maxPermanents,
                maxCounters,
                aiDeckPath,
                webDir,
                startState,
                scenarioGuide,
                dir);
    }

    /** The same settings, with another limit for messages waiting to be sent (see Config.maxSendQueueBytes). */
    public GatewaySettings withMaxSendQueueBytes(int bytes) {
        return new GatewaySettings(
                allowedOrigins,
                maxMessageBytes,
                bytes,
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
                maxPermanents,
                maxCounters,
                aiDeckPath,
                webDir,
                startState,
                scenarioGuide,
                scenarioDir);
    }

    public static GatewaySettings fromConfig() {
        return new GatewaySettings(
                Config.allowedOrigins(),
                Config.maxMessageBytes(),
                Config.maxSendQueueBytes(),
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
                Config.maxPermanents(),
                Config.maxCounters(),
                Config.aiDeckPath(),
                Config.webDir(),
                Config.startState(),
                Config.scenarioGuide(),
                Config.scenarioDir());
    }
}
