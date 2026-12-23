package forgetable.gateway.server;

import forgetable.gateway.Config;

/**
 * Draft limits and defaults (phase 010), read from the FT_DRAFT_* variables by {@link #fromConfig()};
 * tests build their own (e.g. with a short pick timer).
 */
public record DraftSettings(
        String defaultSet, int defaultSeats, int pickTimerSeconds, int maxDrafts, int maxReplays, int maxCubeCards) {

    public static DraftSettings fromConfig() {
        return new DraftSettings(
                Config.draftDefaultSet(),
                Config.draftDefaultSeats(),
                Config.draftPickTimerSeconds(),
                Config.maxDrafts(),
                Config.maxDraftReplays(),
                Config.maxCubeCards());
    }
}
