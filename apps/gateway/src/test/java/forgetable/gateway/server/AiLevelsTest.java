package forgetable.gateway.server;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import forge.ai.AiProfileUtil;
import forge.ai.AiProps;
import forge.ai.LobbyPlayerAi;
import forge.player.GamePlayerUtil;
import forgetable.gateway.Config;
import forgetable.gateway.forge.ForgeBootstrap;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;

/** Forge ignores an unknown profile silently, so this notices if an update renames one. */
class AiLevelsTest {

    @BeforeAll
    static void startForge() {
        ForgeBootstrap.init(Config.forgeAssetsDir());
    }

    @Test
    void everyLevelIsAForgeProfile() {
        for (String level : new String[] {"normal", "hard", "hardest"}) {
            String profile = AiLevels.profileOf(level);
            assertTrue(AiProfileUtil.getAvailableProfiles().contains(profile), level + " = " + profile);
        }
    }

    @Test
    void higherLevelsThinkLonger() {
        int normal = thinkingTime("normal");
        int hard = thinkingTime("hard");
        int hardest = thinkingTime("hardest");
        assertTrue(normal < hard && hard < hardest, normal + " / " + hard + " / " + hardest);
    }

    @Test
    void withoutALevelForgeChoosesItsDefault() {
        assertEquals("", AiLevels.profileOf(null));
        assertNotNull(
                ((LobbyPlayerAi) GamePlayerUtil.createAiPlayer("AI", 1, AiLevels.profileOf(null))).getAiProfile());
    }

    private static int thinkingTime(String level) {
        var player = GamePlayerUtil.createAiPlayer("AI", 1, AiLevels.profileOf(level));
        return Integer.parseInt(AiProfileUtil.getAIProp(player, AiProps.FLAT_MC_TURN_BUDGET_MS));
    }
}
