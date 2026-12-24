package forgetable.gateway.forge;

import com.google.common.eventbus.Subscribe;
import forge.game.Game;
import forge.game.GameEndReason;
import forge.game.event.GameEvent;
import forge.game.event.GameEventCardChangeZone;
import forge.game.event.GameEventCardCounters;
import forge.game.player.Player;
import forge.game.zone.ZoneType;
import forgetable.gateway.protocol.ServerMessage;
import java.util.function.Consumer;

/**
 * Ends a game as a draw when one player has too many permanents, or one card too many counters of one kind. Token
 * copies can grow without bound (27 Doubling Seasons turn one copy into 2^27); Forge then never finishes the effect
 * and fills the memory all games share. Counters grow the same way, and Forge runs the triggers once for every
 * counter added (Card.addCounterInternal): 2^27 counters keep it busy for hours. No game rule: operational limits of
 * the server (FT_MAX_PERMANENTS, FT_MAX_COUNTERS), checked with Forge's own events.
 *
 * <p>The limit has to work in the middle of an effect, because one effect alone can be the endless one. So the guard
 * listens to Forge's "card changed zone" event and throws an {@link Error}: Forge's event bus (Guava) swallows
 * exceptions of a listener but passes an Error on. It leaves the effect and Forge's main loop, and {@link #play}
 * catches it. (Java note: an Error is like an exception, but "catch (Exception e)" does not catch it.)
 */
public final class BoardGuard {

    /** Leaves Forge's effect. Without stack trace and message: nobody reads them. */
    private static final class LimitReached extends Error {
        LimitReached() {
            super(null, null, false, false);
        }
    }

    private final Game game;
    private final int limit;
    private final int counterLimit;
    private final Consumer<ServerMessage.BoardLimit> out;
    private final Thread gameThread = Thread.currentThread();
    private boolean warned;
    /** Ending the game fires events too, the first ones before Forge calls it over. */
    private boolean reached;

    private BoardGuard(Game game, int limit, int counterLimit, Consumer<ServerMessage.BoardLimit> out) {
        this.game = game;
        this.limit = limit;
        this.counterLimit = counterLimit;
        this.out = out;
    }

    /**
     * Plays the whole game on the calling thread, Forge's game thread, until it is over. Called from Forge's
     * start-game hook, right before Forge would enter the same main loop itself (PhaseHandler.startFirstTurn): the
     * only place around the loop where the gateway can catch the guard's Error. Afterwards Forge finds the game over
     * and ends it as usual.
     *
     * @param limit most permanents of one player; counterLimit most counters of one kind on one card; out gets the
     *     messages for everyone at the table
     */
    public static void play(Game game, int limit, int counterLimit, Consumer<ServerMessage.BoardLimit> out) {
        BoardGuard guard = new BoardGuard(game, limit, counterLimit, out);
        game.subscribeToEvents(guard);
        try {
            guard.check(); // a start state may be over the limit already
            game.getPhaseHandler().mainGameLoop();
        } catch (LimitReached e) {
            guard.end();
        } catch (GuardedAi.CopyTooLarge e) {
            // The AI ran into the limit while thinking, in a place where Forge does not give up the try-out itself.
            guard.out.accept(e.limit);
            guard.end();
        }
    }

    private void end() {
        reached = true;
        // The effect may have paused Forge's view updates; without them the clients would never see the end.
        while (game.getTracker().isFrozen()) {
            game.getTracker().unfreeze();
        }
        for (Player p : game.getPlayers()) {
            p.intentionalDraw(); // as Forge does for its own endless loops; otherwise everybody left "wins"
        }
        game.setGameOver(GameEndReason.Draw);
    }

    /** Called by Forge's event bus for every game event, on the thread that caused it. */
    @Subscribe
    public void onEvent(GameEvent event) {
        // A click handled on another thread must not be torn off; the game thread's next event does it.
        if (reached || Thread.currentThread() != gameThread || game.isGameOver()) {
            return;
        }
        if (event instanceof GameEventCardCounters e) {
            // Forge sends it before it runs the triggers for the new counters, so the guard stops it before that loop.
            ServerMessage.BoardLimit over = tooManyCounters(e, counterLimit);
            if (over != null) {
                reached = true;
                out.accept(over);
                throw new LimitReached();
            }
            return;
        }
        if (event instanceof GameEventCardChangeZone e
                && (e.to() == null || e.to().zoneType() != ZoneType.Battlefield)) {
            return;
        }
        check();
    }

    private void check() {
        Player over = overLimit(game, limit);
        if (over != null) {
            reached = true;
            tell(true, over);
            throw new LimitReached();
        }
        Player large = warned ? null : overLimit(game, limit / 2);
        if (large != null) {
            warned = true;
            tell(false, large);
        }
    }

    private void tell(boolean end, Player player) {
        out.accept(permanentsMessage(end, player, limit));
    }

    static ServerMessage.BoardLimit permanentsMessage(boolean end, Player player, int limit) {
        return new ServerMessage.BoardLimit(end, "permanents", player.getName(), permanents(player), limit);
    }

    /**
     * The end message if this event gives one card more counters of one kind than the limit, otherwise null. It names
     * the card's controller, not the card, which may be face down.
     */
    static ServerMessage.BoardLimit tooManyCounters(GameEventCardCounters event, int limit) {
        if (event.newValue() <= limit) {
            return null;
        }
        return new ServerMessage.BoardLimit(
                true, "counters", event.card().getController().getName(), event.newValue(), limit);
    }

    /** The first player with more permanents than this, or null. */
    static Player overLimit(Game game, int limit) {
        for (Player p : game.getPlayers()) {
            if (permanents(p) > limit) {
                return p;
            }
        }
        return null;
    }

    private static int permanents(Player player) {
        return player.getZone(ZoneType.Battlefield).size();
    }
}
