package forgetable.gateway.server;

import forgetable.gateway.Config;
import java.nio.file.Path;
import java.util.List;
import java.util.function.Consumer;

/**
 * All limits the server needs, in one value. Production code builds it from the FT_ environment
 * variables ({@link #fromConfig()}); tests change some values, see {@link #with}.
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

    public static GatewaySettings fromConfig() {
        return new Values().build();
    }

    /**
     * The same settings with some values changed, by name: {@code settings.with(v -> v.maxRooms = 3)}. (A Consumer is a
     * function that gets a value and returns nothing.)
     */
    public GatewaySettings with(Consumer<Values> change) {
        Values values = new Values(this);
        change.accept(values);
        return values.build();
    }

    /** The same settings, but every game starts from this Forge game-state file (see Config.startState). */
    public GatewaySettings withStartState(Path file) {
        return with(v -> {
            v.startState = file;
            v.scenarioGuide = false;
        });
    }

    /** The same settings, with another board limit (see Config.maxPermanents). */
    public GatewaySettings withMaxPermanents(int limit) {
        return with(v -> v.maxPermanents = limit);
    }

    /** The same settings, with another counter limit (see Config.maxCounters). */
    public GatewaySettings withMaxCounters(int limit) {
        return with(v -> v.maxCounters = limit);
    }

    /** The same settings, and the client shows the start state's guide (see Config.scenarioGuide). */
    public GatewaySettings withScenarioGuide() {
        return with(v -> v.scenarioGuide = true);
    }

    /** The same settings, with a folder of test scenarios to choose from (see Config.scenarioDir). */
    public GatewaySettings withScenarioDir(Path dir) {
        return with(v -> v.scenarioDir = dir);
    }

    /** The same settings, with another limit for what waits to be sent (see Config.maxSendQueueBytes). */
    public GatewaySettings withMaxSendQueueBytes(int bytes) {
        return with(v -> v.maxSendQueueBytes = bytes);
    }

    /**
     * The settings while they are put together: a record cannot be changed. A new setting is one more line in the record
     * and in each of the three lists here; the compiler reports a missing one in build().
     */
    public static final class Values {
        public List<String> allowedOrigins = Config.allowedOrigins();
        public int maxMessageBytes = Config.maxMessageBytes();
        public int maxSendQueueBytes = Config.maxSendQueueBytes();
        public int rateLimitPerSecond = Config.rateLimitPerSecond();
        public int rateLimitBurst = Config.rateLimitBurst();
        public int heartbeatTimeoutSeconds = Config.heartbeatTimeoutSeconds();
        public int replyTimeoutSeconds = Config.replyTimeoutSeconds();
        public int reconnectGraceSeconds = Config.reconnectGraceSeconds();
        public int maxRooms = Config.maxRooms();
        public int roomIdleTimeoutSeconds = Config.roomIdleTimeoutSeconds();
        public int roomFinishedTtlSeconds = Config.roomFinishedTtlSeconds();
        public int tipTimeoutMs = Config.tipTimeoutMs();
        public int gameThreadWaitSeconds = Config.gameThreadWaitSeconds();
        public int maxPermanents = Config.maxPermanents();
        public int maxCounters = Config.maxCounters();
        public Path aiDeckPath = Config.aiDeckPath();
        public Path webDir = Config.webDir();
        public Path startState = Config.startState();
        public boolean scenarioGuide = Config.scenarioGuide();
        public Path scenarioDir = Config.scenarioDir();

        private Values() {}

        private Values(GatewaySettings s) {
            allowedOrigins = s.allowedOrigins;
            maxMessageBytes = s.maxMessageBytes;
            maxSendQueueBytes = s.maxSendQueueBytes;
            rateLimitPerSecond = s.rateLimitPerSecond;
            rateLimitBurst = s.rateLimitBurst;
            heartbeatTimeoutSeconds = s.heartbeatTimeoutSeconds;
            replyTimeoutSeconds = s.replyTimeoutSeconds;
            reconnectGraceSeconds = s.reconnectGraceSeconds;
            maxRooms = s.maxRooms;
            roomIdleTimeoutSeconds = s.roomIdleTimeoutSeconds;
            roomFinishedTtlSeconds = s.roomFinishedTtlSeconds;
            tipTimeoutMs = s.tipTimeoutMs;
            gameThreadWaitSeconds = s.gameThreadWaitSeconds;
            maxPermanents = s.maxPermanents;
            maxCounters = s.maxCounters;
            aiDeckPath = s.aiDeckPath;
            webDir = s.webDir;
            startState = s.startState;
            scenarioGuide = s.scenarioGuide;
            scenarioDir = s.scenarioDir;
        }

        private GatewaySettings build() {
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
                    scenarioDir);
        }
    }
}
