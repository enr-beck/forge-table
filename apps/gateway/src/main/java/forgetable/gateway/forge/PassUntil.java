package forgetable.gateway.forge;

import forge.game.GameView;
import forge.game.phase.PhaseType;
import forge.game.player.PlayerView;
import forge.gamemodes.match.AbstractGuiGame;
import forge.gamemodes.match.YieldController;
import forge.gamemodes.match.YieldMarker;
import forge.gamemodes.match.YieldUpdate;
import forge.interfaces.IGameController;
import forgetable.gateway.protocol.PassUntilState;

/**
 * "Pass until this phase of this player" (phase 076): Forge's yield marker. Forge passes until the phase is
 * reached, an opponent casts a spell or attacks this player, or the player cancels.
 *
 * <p>Forge does not ask in a phase the player set no stop for (SkipPhase), not even when the marker ends there. So
 * the target gets a stop for as long as it is needed, like in Forge's own client, and loses it again afterwards.
 */
public final class PassUntil {

    private final AbstractGuiGame gui;
    /** Where the player wants to stop; kept until the game has left that phase. Null = nothing to do. */
    private YieldMarker target;
    /** The player has no stop of their own at the target: take ours away again. */
    private boolean borrowedStop;

    PassUntil(AbstractGuiGame gui) {
        this.gui = gui;
    }

    /** Pass from now on. Returns false if no game is running or Forge never asks in this phase. */
    public boolean start(PlayerView player, PhaseType phase) {
        IGameController controller = gui.getGameController();
        GameView game = gui.getGameView();
        if (controller == null || game == null || phase == PhaseType.UNTAP || phase == PhaseType.CLEANUP) {
            return false;
        }
        boolean atOrPast = YieldController.isPriorityAtOrPastMarker(game, player, phase);
        synchronized (this) {
            YieldController yields = controller.getYieldController();
            returnStop(yields);
            borrowedStop = yields.isSkippingPhase(player, phase);
            yields.setSkipPhase(player, phase, false);
            target = new YieldMarker(player, phase);
        }
        // Not inside "synchronized": Forge passes priority in this call if this player has it.
        controller.sendYieldUpdate(new YieldUpdate.SetMarker(player, phase, atOrPast));
        return true;
    }

    /** Forge asks again at the player's own stops. Nothing happens if it does not pass for this any more. */
    public void stop() {
        IGameController controller = gui.getGameController();
        PlayerView you = gui.getCurrentPlayer();
        if (controller != null && you != null && marker() != null) {
            controller.sendYieldUpdate(new YieldUpdate.ClearMarker(you));
        }
    }

    /**
     * New stops of the player (setPhaseStops): whether this one has to wait because we need the stop there now.
     * skip = the player wants no stop there.
     */
    public synchronized boolean keepsStop(PlayerView player, PhaseType phase, boolean skip) {
        if (target == null || !target.equals(new YieldMarker(player, phase))) {
            return false;
        }
        borrowedStop = skip;
        return true;
    }

    /** Whether the game has reached the phase the player waited for: Forge asks there even without anything to do. */
    synchronized boolean reached() {
        return target != null && atTarget() && marker() == null;
    }

    /** What the browser shows, null = Forge does not pass for this. Called with every state, so it also tidies up. */
    synchronized PassUntilState state() {
        IGameController controller = gui.getGameController();
        if (controller == null) {
            return null;
        }
        YieldController yields = controller.getYieldController();
        YieldMarker marker = yields.getAutoPassUntilMarker();
        // The turn of a player who is out never comes: Forge would pass for the rest of the game.
        if (marker != null && marker.getPhaseOwner().getHasLost()) {
            yields.clearMarker();
            marker = null;
        }
        if (marker == null && target != null && !atTarget()) {
            returnStop(yields);
        }
        return marker == null
                ? null
                : new PassUntilState(
                        marker.getPhaseOwner().getId(), marker.getPhase().name());
    }

    private void returnStop(YieldController yields) {
        if (target != null && borrowedStop) {
            yields.setSkipPhase(target.getPhaseOwner(), target.getPhase(), true);
        }
        target = null;
        borrowedStop = false;
    }

    private boolean atTarget() {
        GameView game = gui.getGameView();
        return game != null
                && game.getPhase() == target.getPhase()
                && target.getPhaseOwner().equals(game.getPlayerTurn());
    }

    private YieldMarker marker() {
        IGameController controller = gui.getGameController();
        return controller == null ? null : controller.getYieldController().getAutoPassUntilMarker();
    }
}
