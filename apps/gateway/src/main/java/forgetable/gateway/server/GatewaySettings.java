package forgetable.gateway.server;

import forgetable.gateway.Config;
import java.nio.file.Path;
import java.util.List;

/**
 * All limits the server needs, in one value. Production code builds it from the FT_ environment
 * variables ({@link #fromConfig()}); tests build their own, e.g. with a short reconnect grace period.
 * (A Java "record" is a small class whose fields are fixed at construction; Java writes the
 * constructor, getters such as maxRooms(), equals and toString for us.)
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
        Path webDir) {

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
                Config.webDir());
    }
}
