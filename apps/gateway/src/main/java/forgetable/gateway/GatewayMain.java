package forgetable.gateway;

import forgetable.gateway.deck.PreconDecks;
import forgetable.gateway.forge.ForgeBootstrap;
import forgetable.gateway.images.CardImages;
import forgetable.gateway.server.GatewayServer;
import forgetable.gateway.server.GatewaySettings;

/** Starts Forge once, then the HTTP/WebSocket server. Settings: see Config / .env.example. */
public final class GatewayMain {

    private GatewayMain() {}

    public static void main(String[] args) {
        long t0 = System.currentTimeMillis();
        ForgeBootstrap.init(Config.forgeAssetsDir());
        System.out.printf("Forge initialised in %d ms%n", System.currentTimeMillis() - t0);
        PreconDecks.warmUp();

        CardImages images = CardImages.fromConfig();
        if (images != null) {
            System.out.printf("Card images from Scryfall, cached in %s (FT_IMAGE_CACHE_DIR)%n", Config.imageCacheDir());
        } else {
            System.out.println("Card images switched off (FT_IMAGES_ENABLED=false): clients show text cards.");
        }
        GatewayServer server = new GatewayServer(GatewaySettings.fromConfig(), images);
        int port = server.start(Config.host(), Config.port());
        System.out.printf(
                "forge-table gateway listening on http://%s:%d (web client: /, test console: /console/, WebSocket: /ws)%n",
                Config.host(), port);
    }
}
