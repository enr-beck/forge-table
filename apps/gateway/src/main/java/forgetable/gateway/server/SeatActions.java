package forgetable.gateway.server;

import forge.game.GameView;
import forge.game.player.PlayerView;
import forge.gamemodes.match.NextGameDecision;
import forge.gamemodes.match.input.Input;
import forge.gamemodes.net.ProtocolGuiGame;
import forge.gui.FThreads;
import forge.interfaces.IGameController;
import forge.player.PlayerControllerHuman;
import forgetable.gateway.Threads;
import forgetable.gateway.forge.InputGate;
import forgetable.gateway.forge.JsonGuiRemote;
import forgetable.gateway.protocol.ClientAction;
import forgetable.gateway.protocol.ServerMessage;
import java.time.Duration;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.atomic.AtomicReference;

/**
 * When a player's actions reach Forge: one after the other on the seat's own thread, because Forge may ask a follow-up
 * question while handling a click (see phase 003), and only while Forge's game thread stands still (InputGate). What an
 * action does is in PlayerActions. Created with the seat's GUI, right before the match starts.
 */
final class SeatActions {

    private final Room room;
    private final Seat seat;
    private final ProtocolGuiGame gui;
    private final JsonGuiRemote remote;
    /** The room's gate between the players' actions and Forge's game thread (one per room, see InputGate). */
    private final InputGate inputGate;

    private final PlayerActions player;
    /** The action thread. An ExecutorService runs the tasks it is given, here one at a time in their order. */
    private final ExecutorService thread;

    SeatActions(Room room, Seat seat, ProtocolGuiGame gui, JsonGuiRemote remote, Duration tipLimit) {
        this.room = room;
        this.seat = seat;
        this.gui = gui;
        this.remote = remote;
        this.inputGate = room.inputGate();
        this.player = new PlayerActions(room, seat, gui, remote, tipLimit);
        this.thread =
                Executors.newSingleThreadExecutor(Threads.daemons("seat-actions-" + room.code + "-" + seat.index));
    }

    boolean isShutdown() {
        return thread.isShutdown();
    }

    void shutdown() {
        thread.shutdownNow();
    }

    /** Forge's controller of this human while a game is running, otherwise null. */
    PlayerControllerHuman runningGame() {
        return player.runningGame();
    }

    /** Takes an action on arrival (WebSocket thread) and queues it. */
    void act(ClientAction action) {
        if (action instanceof ClientAction.Concede) {
            concede();
            return;
        }
        if (action instanceof ClientAction.NextGame) {
            room.nextGame(seat); // checks the room, then calls nextGame() below
            return;
        }
        if (action instanceof ClientAction.OfferDraw
                || action instanceof ClientAction.AnswerDraw
                || action instanceof ClientAction.ReorderHand) {
            thread.submit(() -> runWhenGameWaits(action));
            return;
        }
        // Remember which prompt the click is for now, on arrival: by the time it runs, an earlier
        // click may have answered that prompt already.
        Input prompt = player.openPrompt();
        int finishedRequests = remote.finishedRequests();
        thread.submit(() -> {
            // A click can make Forge ask back (ability menu), which blocks this thread. Clicks made beside
            // the open menu pile up here; they must not be carried out once the menu is answered.
            // Neither may a click start anything once the player concedes or leaves behind it.
            boolean besideQuestion = remote.finishedRequests() != finishedRequests;
            if (!besideQuestion && !remote.isGivingUp() || action instanceof ClientAction.SetPhaseStops) {
                runAction(action, prompt);
            }
        });
    }

    /**
     * Concedes for this player (asked to, left the room, or did not come back in time). Forge decides
     * the outcome; afterwards every open question in the room is cancelled so the game thread can finish.
     */
    void concede() {
        remote.startGivingUp(); // an open ability menu holds up the action thread: close it first
        thread.submit(() -> {
            remote.givingUpRuns();
            try {
                concedeWhenGameWaits();
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt(); // room shut down meanwhile
            }
        });
    }

    /**
     * Action thread: Forge ends the game on this thread when a player concedes, so it must not run beside the
     * game thread (see InputGate): it waits until the game thread waits for someone, then cancels every open
     * question in the room so the game thread can finish.
     */
    private void concedeWhenGameWaits() throws InterruptedException {
        GameView game = gui.getGameView();
        if (game == null) {
            room.cancelOpenRequests();
            return;
        }
        inputGate.runWhenGameWaits(game, room.gameThreadWait(), () -> {
            IGameController controller = gui.getGameController();
            PlayerView you = remote.projector().you();
            // With more than two players a player who lost stays at the table (phase 050); conceding again would
            // only change Forge's reason for the loss.
            boolean out = you != null && you.getHasLost();
            if (controller != null && !game.isGameOver() && !out) {
                controller.concede();
            }
            if (othersStillIn(game, you) <= 1) {
                room.cancelOpenRequests(); // the game ends: nobody is asked anything any more
            } else {
                remote.cancelOpenRequests(); // the game goes on for the others, with their open questions
                // Forge's game thread may still wait for this player's input (e.g. their priority). Forge releases
                // such inputs only once the whole game is over (DrawOfferCoordinator.releaseInputQueues), so with
                // three or four players the game would wait for the player who left for ever (found by FuzzTest).
                // Released, the input counts as "pass", and Forge skips a player who lost from then on.
                if (controller instanceof PlayerControllerHuman human) {
                    human.getInputQueue().onGameOver(true);
                }
            }
        });
    }

    /** How many players other than this one have not lost yet (Forge's PlayerView.getHasLost). */
    private static long othersStillIn(GameView game, PlayerView you) {
        if (game.getPlayers() == null) {
            return 0;
        }
        return game.getPlayers().stream()
                .filter(p -> !p.equals(you) && !p.getHasLost())
                .count();
    }

    /**
     * Between the games of a match (phase 012): this player is ready for the next game. Forge's HostedMatch
     * starts it once every human has said so (then asks each for their sideboard). Ignored while a game runs
     * and once the match is decided, where Forge would start a game anyway.
     */
    void nextGame() {
        thread.submit(() -> {
            IGameController controller = gui.getGameController();
            GameView game = gui.getGameView();
            if (controller != null && game != null && game.isGameOver() && !game.isMatchOver()) {
                try {
                    // Forge ends the old game and starts the next one on this thread: not while the old
                    // game thread still sends that game's last events (both would walk the game graph).
                    inputGate.awaitGameEnded(game, room.gameThreadWait());
                } catch (InterruptedException e) {
                    Thread.currentThread().interrupt();
                    return;
                }
                controller.nextGameDecision(NextGameDecision.CONTINUE);
            }
        });
    }

    /**
     * Gives up the whole match: concedes a running game, then quits (Forge's NextGameDecision.QUIT ends the
     * match for everyone), so nobody waits for a next game.
     */
    void quitMatch() {
        remote.startGivingUp(); // as in concede
        thread.submit(() -> {
            remote.givingUpRuns();
            try {
                concedeWhenGameWaits();
                IGameController controller = gui.getGameController();
                GameView game = gui.getGameView();
                if (controller != null) {
                    if (game != null) {
                        inputGate.awaitGameEnded(game, room.gameThreadWait()); // as in nextGame
                    }
                    controller.nextGameDecision(NextGameDecision.QUIT);
                }
                room.cancelOpenRequests();
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
            }
        });
    }

    /**
     * Action thread: draw offers and the hand order (phase 048) change the game outside of any prompt. Forge's
     * DrawOfferCoordinator ends the game on this thread once everybody has accepted, as a concede does, and
     * reorderHand changes the hand zone. So both wait until the game thread waits for someone (InputGate).
     */
    private void runWhenGameWaits(ClientAction action) {
        GameView game = gui.getGameView();
        if (game == null) {
            return;
        }
        try {
            inputGate.runWhenGameWaits(game, room.gameThreadWait(), () -> {
                IGameController controller = gui.getGameController();
                if (controller == null || game.isGameOver()) {
                    return;
                }
                perform(action);
                if (game.isGameOver()) {
                    room.cancelOpenRequests(); // a draw was agreed: let the game thread finish, as after a concede
                }
            });
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt(); // room shut down meanwhile
        }
    }

    /**
     * A click answers only the prompt that was open when it arrived. Cancel also means something
     * without a prompt: Forge then ends auto-pass. Yield settings always run, but may end an open prompt.
     * All go through the input gate so they never walk the game graph together with Forge's
     * game thread or GUI thread (see InputGate).
     */
    private void runAction(ClientAction action, Input prompt) {
        Runnable afterGuiThread = () -> {
            // Before parking, the game thread queued the prompt's display on the GUI thread
            // (InputProxy → invokeInEdtLater), and that display walks the game graph too.
            // An empty task on the GUI thread returns once everything queued before it is done.
            FThreads.invokeInEdtAndWait(() -> {});
            perform(action);
        };
        try {
            if (!answersPrompt(action, prompt)) {
                inputGate.runWithoutWaiting(afterGuiThread);
            } else if (prompt != null) {
                inputGate.runWhenAwaitingInput(() -> player.openPrompt() == prompt, afterGuiThread);
            } else if (action instanceof ClientAction.Cancel && player.openPrompt() == null) {
                inputGate.runWithoutWaiting(() -> perform(action));
            }
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt(); // room shut down while the action waited
        }
    }

    /** Clicks that answer Forge's current input; they go through the input gate. */
    private static boolean answersPrompt(ClientAction action, Input prompt) {
        // Passing the turn also ends the attack or block declaration (see PlayerActions).
        return (action instanceof ClientAction.PassUntilEndOfTurn || action instanceof ClientAction.PassUntil)
                        && PlayerActions.isCombatDeclaration(prompt)
                || action instanceof ClientAction.SelectCard
                || action instanceof ClientAction.SelectCards
                || action instanceof ClientAction.AlwaysAnswer
                || action instanceof ClientAction.SelectPlayer
                || action instanceof ClientAction.SelectStackItem
                || action instanceof ClientAction.Ok
                || action instanceof ClientAction.Cancel
                || action instanceof ClientAction.UseMana
                || action instanceof ClientAction.AskTip // does not answer it, but needs the game to stand still
                || action instanceof ClientAction.Undo;
    }

    /**
     * For tests (FuzzBot): Forge's open prompt for this player, once every click that has arrived is handled, the game
     * thread is parked on the prompt and its display is sent; null if Forge asks nothing by then. A Future is a result
     * that comes later: this runs in line behind the clicks, on the thread that handles them.
     */
    Future<Input> settledPrompt() {
        return thread.submit(() -> {
            Input prompt = player.openPrompt();
            AtomicReference<Input> settled = new AtomicReference<>();
            if (prompt != null) {
                inputGate.runWhenAwaitingInput(() -> player.openPrompt() == prompt, () -> {
                    FThreads.invokeInEdtAndWait(() -> {}); // as in runAction
                    settled.set(prompt);
                });
            }
            return settled.get();
        });
    }

    /** The one place where a refused or failed action becomes an error message for this player. */
    private void perform(ClientAction action) {
        try {
            player.perform(action);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt(); // room shut down while Forge paid
        } catch (RoomException e) {
            seat.send(new ServerMessage.ProtocolError(e.code(), e.getMessage()));
        } catch (RuntimeException e) {
            // The client only gets the short text; the full stack trace goes to the server log.
            System.err.println("action " + action + " failed:");
            e.printStackTrace();
            seat.send(new ServerMessage.ProtocolError("action_failed", e.toString()));
        }
    }
}
