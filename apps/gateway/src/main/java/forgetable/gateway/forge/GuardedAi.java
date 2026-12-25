package forgetable.gateway.forge;

import com.google.common.eventbus.Subscribe;
import forge.ai.LobbyPlayerAi;
import forge.game.Game;
import forge.game.event.GameEvent;
import forge.game.event.GameEventCardChangeZone;
import forge.game.event.GameEventCardCounters;
import forge.game.player.Player;
import forge.player.GamePlayerUtil;
import forgetable.gateway.protocol.ServerMessage;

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
        /** What the table is told if the try-out ends the real game (see BoardGuard.play). */
        final transient ServerMessage.BoardLimit limit;

        CopyTooLarge(ServerMessage.BoardLimit limit) {
            super("the AI's copy of the game is over a board limit");
            this.limit = limit;
        }
    }

    private final int limit;
    private final int counterLimit;

    private GuardedAi(LobbyPlayerAi ai, int limit, int counterLimit) {
        super(ai.getName(), null);
        setAiProfile(ai.getAiProfile());
        setAvatarIndex(ai.getAvatarIndex());
        setSleeveIndex(ai.getSleeveIndex());
        this.limit = limit;
        this.counterLimit = counterLimit;
    }

    /** An AI player as Forge makes it (GamePlayerUtil.createAiPlayer), with these limits (see BoardGuard). */
    public static GuardedAi create(String name, int avatar, String profile, int limit, int counterLimit) {
        return new GuardedAi((LobbyPlayerAi) GamePlayerUtil.createAiPlayer(name, avatar, profile), limit, counterLimit);
    }

    @Override
    public Player createIngamePlayer(Game game, int id) {
        Player player = super.createIngamePlayer(game, id);
        game.subscribeToEvents(new CopyGuard(game, limit, counterLimit));
        return player;
    }

    /** Listens in every game this AI plays in; acts only in copies (BoardGuard looks after the real game). */
    static final class CopyGuard {
        private final Game game;
        private final int limit;
        private final int counterLimit;

        CopyGuard(Game game, int limit, int counterLimit) {
            this.game = game;
            this.limit = limit;
            this.counterLimit = counterLimit;
        }

        /** Called by Forge's event bus, see BoardGuard: an Error is the only thing it lets through. */
        @Subscribe
        public void onEvent(GameEvent event) {
            if (!game.isSimulationCopy()) {
                return;
            }
            if (event instanceof GameEventCardCounters e) {
                ServerMessage.BoardLimit over = BoardGuard.tooManyCounters(e, counterLimit);
                if (over != null) {
                    throw new CopyTooLarge(over);
                }
            } else if (event instanceof GameEventCardChangeZone) {
                Player player = BoardGuard.overLimit(game, limit);
                if (player != null) {
                    throw new CopyTooLarge(BoardGuard.permanentsMessage(true, player, limit));
                }
            }
        }
    }
}
