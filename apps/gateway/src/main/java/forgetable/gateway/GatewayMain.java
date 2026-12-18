package forgetable.gateway;

import forgetable.gateway.forge.ForgeBootstrap;
import forgetable.gateway.server.GatewayServer;

/** Starts Forge once, then the HTTP/WebSocket server. Settings: see Config / .env.example. */
public final class GatewayMain {

    private GatewayMain() {
    }

    public static void main(String[] args) {
        long t0 = System.currentTimeMillis();
        ForgeBootstrap.init(Config.forgeAssetsDir());
        System.out.printf("Forge initialised in %d ms%n", System.currentTimeMillis() - t0);

        GatewayServer server = new GatewayServer(Config.allowedOrigins(), Config.maxMessageBytes());
        int port = server.start(Config.host(), Config.port());
        System.out.printf("forge-table gateway listening on http://%s:%d (test console: /, WebSocket: /ws)%n",
                Config.host(), port);
    }
}
