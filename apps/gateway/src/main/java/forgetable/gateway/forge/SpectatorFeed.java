package forgetable.gateway.forge;

import forge.game.GameView;
import forge.game.card.CardView;
import forge.game.player.PlayerView;
import forge.gamemodes.match.AbstractGuiGame;
import forge.gamemodes.net.IRemote;
import forge.gamemodes.net.ProtocolGuiGame;
import forge.gamemodes.net.event.IdentifiableNetEvent;
import forge.gamemodes.net.event.NetEvent;
import forgetable.gateway.images.ImageRegistry;
import forgetable.gateway.protocol.ServerMessage;
import java.util.ArrayList;
import java.util.List;

/**
 * What spectators of a room see (phase 051): the game as a player's GUI holds it, but only the cards every player
 * may see. A spectator must not learn more than either player, so their hands, face-down cards and cards revealed
 * to one player only stay hidden; that is Forge's own visibility (CardView.canBeShownTo) asked for each player.
 * Forge's spectator mode would show everything (AbstractGuiGame.mayView without local players), so it is not used.
 * <p>
 * The feed reads the live game view of one player's GUI (the same process); the room calls {@link #update} whenever
 * that player gets a new state. All spectators of a room share one feed: they all see the same.
 */
public final class SpectatorFeed {

    /** The player's GUI whose game view is read; HostedMatch gives it each game's view. */
    private final AbstractGuiGame watched;
    /** A GUI of its own only to hold the game view and to answer mayView for the projector. */
    private final PublicOnlyGui gui = new PublicOnlyGui();

    private final ViewProjector projector;
    private final GameLogFeed logFeed;
    /** The game whose gameOver was sent last. */
    private GameView gameOverSentFor;

    public SpectatorFeed(AbstractGuiGame watched, ImageRegistry images) {
        this.watched = watched;
        this.projector = ViewProjector.forSpectators(gui, images);
        this.logFeed = new GameLogFeed(projector::visibleCardId, projector::text);
    }

    /** The messages since the last call: state, new log lines, and gameOver once per game. Empty before a game. */
    public synchronized List<ServerMessage> update() {
        List<ServerMessage> out = new ArrayList<>();
        GameView game = follow();
        if (game == null) {
            return out;
        }
        out.add(new ServerMessage.State(projector.snapshot()));
        ServerMessage.GameLogMessage log = logFeed.update(game.getGameLog());
        if (log != null) {
            out.add(log);
        }
        if (game.isGameOver() && gameOverSentFor != game) {
            gameOverSentFor = game;
            out.add(gameOver(game));
        }
        return out;
    }

    /** Everything for a spectator who just came in: state, the whole log so far, gameOver if the game is over. */
    public synchronized List<ServerMessage> all() {
        List<ServerMessage> out = new ArrayList<>();
        GameView game = follow();
        if (game == null) {
            return out;
        }
        out.add(new ServerMessage.State(projector.snapshot()));
        logFeed.update(game.getGameLog());
        ServerMessage.GameLogMessage log = logFeed.all();
        if (log != null) {
            out.add(log);
        }
        if (game.isGameOver()) {
            out.add(gameOver(game));
        }
        return out;
    }

    /** Takes over the watched GUI's game view; a new object means the next game of a match. */
    private GameView follow() {
        GameView game = watched.getGameView();
        if (game != gui.getGameView()) {
            gui.setGameView(null); // without this setGameView would copy into the old game's view
            gui.setGameView(game);
        }
        return game;
    }

    private static ServerMessage.GameOver gameOver(GameView game) {
        return new ServerMessage.GameOver(JsonGuiRemote.winner(game), MatchScores.info(game.getMatch()));
    }

    /**
     * Forge's GUI class with a visibility for spectators: a card only if Forge lets every player see it, and never
     * the other face of a face-down card. It sends nothing anywhere (the remote below drops everything).
     */
    private static final class PublicOnlyGui extends ProtocolGuiGame {

        PublicOnlyGui() {
            super(new IRemote() {
                @Override
                public void send(NetEvent event) {}

                @Override
                public Object sendAndWait(IdentifiableNetEvent event) {
                    return null;
                }
            });
        }

        @Override
        public boolean mayView(CardView c) {
            GameView game = getGameView();
            if (c == null || game == null || game.getPlayers() == null) {
                return false;
            }
            for (PlayerView p : game.getPlayers()) {
                if (!c.canBeShownTo(p)) {
                    return false;
                }
            }
            return true;
        }

        @Override
        public boolean mayFlip(CardView c) {
            return c != null && !c.isFaceDown() && super.mayFlip(c);
        }
    }
}
