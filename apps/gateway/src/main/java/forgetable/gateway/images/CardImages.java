package forgetable.gateway.images;

import forgetable.gateway.Config;
import forgetable.gateway.GatewayVersion;

/**
 * The two parts of the image feature that the rest of the gateway needs: the registry (used when
 * building game states) and the cache (used by GET /img/{id}). Null everywhere = images switched off.
 */
public record CardImages(ImageRegistry registry, ImageCache cache) {

    /** Built from the FT_IMAGE* settings; null if FT_IMAGES_ENABLED=false. */
    public static CardImages fromConfig() {
        if (!Config.imagesEnabled()) {
            return null;
        }
        ImageRegistry registry = new ImageRegistry(ScryfallUrls::forForgeKey, StandardArt::keyFor);
        ImageCache cache = new ImageCache(
                Config.imageCacheDir(),
                registry,
                new MinIntervalLimiter(Config.scryfallMinIntervalMs()),
                new ScryfallDownloader(Config.imageTimeoutSeconds(), Config.imageMaxBytes(), GatewayVersion.value()),
                Config.imageRetrySeconds() * 1000L);
        return new CardImages(registry, cache);
    }
}
