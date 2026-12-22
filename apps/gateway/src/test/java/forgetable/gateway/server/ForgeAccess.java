package forgetable.gateway.server;

import forge.gamemodes.match.input.BusyInput;
import forge.gamemodes.match.input.Input;
import forge.player.PlayerControllerHuman;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.TimeoutException;

/** Lets tests in other packages look at the Forge game behind a seat (Seat is visible in this package only). */
public final class ForgeAccess {

    private ForgeAccess() {}

    /** The human with this session token (from the "joined" message). */
    public static PlayerControllerHuman human(GatewayServer server, String token) {
        return server.registry().resume(token).seat().runningGame();
    }

    /**
     * Whether Forge waits for a click of this human: all clicks so far are handled, the game thread is parked on an
     * open prompt and has sent its display. False also if that takes longer than limitMillis; just ask again.
     */
    public static boolean waitsForClick(GatewayServer server, String token, long limitMillis)
            throws InterruptedException {
        Seat seat = server.registry().resume(token).seat();
        if (seat.runningGame() == null) {
            return false;
        }
        Future<Input> prompt = seat.settledPrompt();
        try {
            Input open = prompt.get(limitMillis, TimeUnit.MILLISECONDS);
            return open != null && !BusyInput.isBusy(open);
        } catch (TimeoutException e) {
            prompt.cancel(false); // false = do not interrupt it, it may already hold the game
            return false;
        } catch (ExecutionException e) {
            throw new IllegalStateException(e.getCause());
        }
    }
}
