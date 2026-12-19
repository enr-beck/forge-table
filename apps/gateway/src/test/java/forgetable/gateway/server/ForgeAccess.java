package forgetable.gateway.server;

import forge.player.PlayerControllerHuman;

/** Lets tests in other packages look at the Forge game behind a seat (Seat is visible in this package only). */
public final class ForgeAccess {

    private ForgeAccess() {}

    /** The human with this session token (from the "joined" message). */
    public static PlayerControllerHuman human(GatewayServer server, String token) {
        return server.registry().resume(token).seat().runningGame();
    }
}
