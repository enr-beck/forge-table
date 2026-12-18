package forgetable.gateway.server;

import java.io.IOException;
import java.time.Duration;
import java.util.EnumSet;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

import forge.card.MagicColor;
import forge.deck.Deck;
import forge.game.GameRules;
import forge.game.GameType;
import forge.game.card.CardView;
import forge.game.player.PlayerView;
import forge.game.player.RegisteredPlayer;
import forge.gamemodes.match.HostedMatch;
import forge.gamemodes.net.ProtocolGuiGame;
import forge.gui.interfaces.IGuiGame;
import forge.interfaces.IGameController;
import forge.player.GamePlayerUtil;
import forgetable.gateway.Config;
import forgetable.gateway.deck.ForgeDecks;
import forgetable.gateway.forge.JsonGuiRemote;
import forgetable.gateway.protocol.ClientAction;
import forgetable.gateway.protocol.ClientMessage;
import forgetable.gateway.protocol.ServerMessage;

/**
 * One browser connection = one human player in one game against the AI (phase 003).
 *
 * Threads: messages arrive on the WebSocket thread. Replies are handed straight to the waiting
 * game thread. Clicks/buttons run on this session's own action thread, because Forge may ask a
 * follow-up question while handling a click, and that question must not block the WebSocket thread.
 */
public final class Session {

    private final JsonGuiRemote.Outbox out;
    private final ExecutorService actions;
    private JsonGuiRemote remote;
    private ProtocolGuiGame gui;
    private boolean started;

    public Session(JsonGuiRemote.Outbox out, String name) {
        this.out = out;
        this.actions = Executors.newSingleThreadExecutor(r -> {
            Thread t = new Thread(r, "session-actions-" + name);
            t.setDaemon(true); // a daemon thread does not keep the JVM alive
            return t;
        });
    }

    public void onMessage(ClientMessage message) {
        if (message instanceof ClientMessage.Ping) {
            out.send(new ServerMessage.Pong());
        } else if (message instanceof ClientMessage.StartVsAi start) {
            actions.submit(() -> startVsAi(start));
        } else if (message instanceof ClientMessage.Action action) {
            actions.submit(() -> act(action.action()));
        } else if (message instanceof ClientMessage.Reply reply) {
            if (remote == null) {
                error("no_game", "No game is running.");
                return;
            }
            try {
                remote.onReply(reply.requestId(), reply.value());
            } catch (IllegalArgumentException e) {
                error("invalid_reply", e.getMessage());
            }
        } else {
            // Room messages (protocol 3) are wired up in the next phase 005 work packages.
            error("not_supported", "Message type not supported yet: " + message.getClass().getSimpleName());
        }
    }

    /** Connection closed: unblock open questions, concede a running game, stop the action thread. */
    public void onClose() {
        if (remote != null) {
            remote.close();
            actions.submit(() -> {
                IGameController controller = gui.getGameController();
                if (controller != null && gui.getGameView() != null && !gui.getGameView().isGameOver()) {
                    controller.concede();
                }
            });
        }
        actions.shutdown();
    }

    // ------------------------------------------------------------------ actions (run on the action thread)

    private void startVsAi(ClientMessage.StartVsAi start) {
        if (started) {
            error("already_started", "This connection already has a game.");
            return;
        }
        Deck humanDeck;
        Deck aiDeck;
        try {
            humanDeck = ForgeDecks.fromText("player", nullToEmpty(start.deck()));
            aiDeck = start.aiDeck() == null
                    ? ForgeDecks.fromFile(Config.aiDeckPath())
                    : ForgeDecks.fromText("ai", start.aiDeck());
        } catch (IllegalArgumentException | IOException e) {
            error("invalid_deck", e.getMessage());
            return;
        }
        if (humanDeck.getMain().countAll() == 0 || aiDeck.getMain().countAll() == 0) {
            error("invalid_deck", "A deck is empty.");
            return;
        }
        started = true;

        String name = cleanName(start.playerName());
        RegisteredPlayer human = new RegisteredPlayer(humanDeck);
        human.setPlayer(GamePlayerUtil.getGuiPlayer(name, 0, 0, false));
        RegisteredPlayer ai = new RegisteredPlayer(aiDeck);
        ai.setPlayer(GamePlayerUtil.createAiPlayer("AI", 1));

        remote = new JsonGuiRemote(out, Duration.ofSeconds(Config.replyTimeoutSeconds()));
        gui = new ProtocolGuiGame(remote);
        remote.attach(gui);

        GameRules rules = new GameRules(GameType.Constructed);
        rules.setAppliedVariants(EnumSet.of(GameType.Constructed));
        rules.setGamesPerMatch(1);
        Map<RegisteredPlayer, IGuiGame> guis = new HashMap<>();
        guis.put(human, gui);
        // HostedMatch wires our GUI to the human's PlayerControllerHuman and runs the game on its own thread.
        new HostedMatch().startMatch(rules, EnumSet.of(GameType.Constructed), List.of(human, ai), guis, null);
    }

    private void act(ClientAction action) {
        IGameController controller = gui == null ? null : gui.getGameController();
        if (controller == null) {
            error("no_game", "No game is running.");
            return;
        }
        try {
            if (action instanceof ClientAction.SelectCard a) {
                CardView card = remote.projector().findVisibleCard(a.cardId());
                if (card == null) {
                    error("unknown_card", "No visible card with id " + a.cardId());
                    return;
                }
                controller.selectCard(card, null, null);
            } else if (action instanceof ClientAction.SelectPlayer a) {
                PlayerView player = remote.projector().findPlayer(a.playerId());
                if (player == null) {
                    error("unknown_player", "No player with id " + a.playerId());
                    return;
                }
                controller.selectPlayer(player, null);
            } else if (action instanceof ClientAction.Ok) {
                controller.selectButtonOk();
            } else if (action instanceof ClientAction.Cancel) {
                controller.selectButtonCancel();
            } else if (action instanceof ClientAction.UseMana a) {
                Byte color = manaColor(a.color());
                if (color == null) {
                    error("invalid_color", "Unknown mana color: " + a.color());
                    return;
                }
                controller.useMana(color);
            } else if (action instanceof ClientAction.Undo) {
                controller.undoLastAction();
            } else if (action instanceof ClientAction.Concede) {
                controller.concede();
            }
        } catch (RuntimeException e) {
            error("action_failed", e.toString());
        }
    }

    // ------------------------------------------------------------------ helpers

    private void error(String code, String text) {
        out.send(new ServerMessage.ProtocolError(code, text == null ? "" : text));
    }

    private static Byte manaColor(String c) {
        if (c == null) {
            return null;
        }
        return switch (c) {
            case "W" -> MagicColor.WHITE;
            case "U" -> MagicColor.BLUE;
            case "B" -> MagicColor.BLACK;
            case "R" -> MagicColor.RED;
            case "G" -> MagicColor.GREEN;
            case "C" -> MagicColor.COLORLESS;
            default -> null;
        };
    }

    private static String cleanName(String name) {
        String n = name == null ? "" : name.strip();
        if (n.isEmpty()) {
            return "Player";
        }
        return n.length() > 30 ? n.substring(0, 30) : n;
    }

    private static String nullToEmpty(String s) {
        return s == null ? "" : s;
    }
}
