package forgetable.gateway.forge;

import forge.game.player.Player;
import java.time.Duration;

/** Test access to the bare question (AiTips.choose is visible in this package only): the game is not put back. */
public final class AiTipsProbe {

    private AiTipsProbe() {}

    public static AiTips.Tip choose(Player player, Duration limit, long seed) {
        return AiTips.choose(player, limit, seed);
    }
}
