package forgetable.gateway.forge;

import com.google.common.eventbus.Subscribe;
import forge.ai.LobbyPlayerAi;
import forge.game.Game;
import forge.game.event.GameEvent;
import forge.game.event.GameEventCardChangeZone;
import forge.game.player.Player;
import forge.player.GamePlayerUtil;

/**
 * Forge's AI player with the board limit of {@link BoardGuard} also in the copies of the game it thinks in. Forge's AI
 * tries spells out in a copy ("Flat Monte Carlo") on the game thread, without a time limit inside one effect: with 27
 * Doubling Seasons it never came back from creating tokens there, before it even cast the spell. Forge builds every
 * copy with the same lobby player, so {@link #createIngamePlayer} is where the gateway gets to see a copy.
 */
public final class GuardedAi extends LobbyPlayerAi {

    /**
     * Ends the try-out. An OutOfMemoryError, because Forge gives up a try-out with that and lets its AI choose without
     * it ("a runaway copy must not kill the real game", FlatMonteCarloPicker.rollout).
     */
    static final class CopyTooLarge extends OutOfMemoryError {
        final transient Player player;

        CopyTooLarge(Player player) {
            super("a player has too many permanents in the AI's copy of the game");
            this.player = player;
        }
    }

    private final int limit;

    private GuardedAi(LobbyPlayerAi ai, int limit) {
        super(ai.getName(), null);
        setAiProfile(ai.getAiProfile());
        setAvatarIndex(ai.getAvatarIndex());
        setSleeveIndex(ai.getSleeveIndex());
        this.limit = limit;
    }

    /** An AI player as Forge makes it (GamePlayerUtil.createAiPlayer), with this limit. */
    public static GuardedAi create(String name, int avatar, String profile, int limit) {
        return new GuardedAi((LobbyPlayerAi) GamePlayerUtil.createAiPlayer(name, avatar, profile), limit);
    }

    @Override
    public Player createIngamePlayer(Game game, int id) {
        Player player = super.createIngamePlayer(game, id);
        game.subscribeToEvents(new CopyGuard(game, limit));
        return player;
    }

    /** Listens in every game this AI plays in; acts only in copies (BoardGuard looks after the real game). */
    static final class CopyGuard {
        private final Game game;
        private final int limit;

        CopyGuard(Game game, int limit) {
            this.game = game;
            this.limit = limit;
        }

        /** Called by Forge's event bus, see BoardGuard: an Error is the only thing it lets through. */
        @Subscribe
        public void onEvent(GameEvent event) {
            if (event instanceof GameEventCardChangeZone && game.isSimulationCopy()) {
                Player player = BoardGuard.overLimit(game, limit);
                if (player != null) {
                    throw new CopyTooLarge(player);
                }
            }
        }
    }
}
