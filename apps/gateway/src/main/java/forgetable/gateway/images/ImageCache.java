package forgetable.gateway.images;

import java.io.IOException;
import java.nio.file.AtomicMoveNotSupportedException;
import java.nio.file.Files;
import java.nio.file.NoSuchFileException;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Card images on disk, one file per image id ({@code <dir>/<id>.img}), and a second one for the
 * artwork alone ({@code <dir>/<id>-art.img}) if a player asked for that. A miss is downloaded once
 * (through the shared rate limiter), stored, and served from disk from then on – for every player
 * and across restarts. java.nio.file.Files is the JDK's helper class for reading, writing and
 * moving files.
 */
public final class ImageCache {

    /** One image ready to send: its bytes and the matching Content-Type. */
    public record Image(byte[] bytes, String contentType) {}

    private final Path dir;
    private final ImageRegistry registry;
    private final MinIntervalLimiter limiter;
    private final ImageDownloader downloader;
    private final long retryMillis;
    /** File name -> time of the last failed download; no new attempt before retryMillis have passed. */
    private final Map<String, Long> failedAt = new ConcurrentHashMap<>();
    /** One lock object per file name, so two players asking for the same new image cause one download. */
    private final Map<String, Object> locks = new ConcurrentHashMap<>();

    public ImageCache(
            Path dir,
            ImageRegistry registry,
            MinIntervalLimiter limiter,
            ImageDownloader downloader,
            long retryMillis) {
        this.dir = dir;
        this.registry = registry;
        this.limiter = limiter;
        this.downloader = downloader;
        this.retryMillis = retryMillis;
    }

    /** The whole card, see {@link #get(String, boolean)}. */
    public Image get(String id) throws InterruptedException {
        return get(id, false);
    }

    /**
     * The image for this id (artOnly: only the artwork, without the card's frame), or null if there is
     * none: unknown or malformed id, Scryfall has no image, network error (retried after FT_IMAGE_RETRY_SECONDS). Blocks while downloading.
     */
    public Image get(String id, boolean artOnly) throws InterruptedException {
        if (!ImageRegistry.isValidId(id)) {
            return null; // never build a path from anything but 32 hex characters
        }
        String name = artOnly ? id + "-art" : id;
        Path file = dir.resolve(name + ".img");
        Image cached = read(file);
        if (cached != null) {
            return cached;
        }
        String url = registry.urlFor(id);
        if (url == null) {
            return null; // not handed out by this gateway: no open proxy
        }
        if (artOnly) {
            url = ScryfallUrls.artOnly(url);
        }
        synchronized (locks.computeIfAbsent(name, k -> new Object())) {
            cached = read(file); // another thread may have fetched it while we waited
            if (cached != null) {
                return cached;
            }
            Long failed = failedAt.get(name);
            if (failed != null && System.currentTimeMillis() - failed < retryMillis) {
                return null;
            }
            try {
                limiter.await();
                byte[] bytes = downloader.download(url);
                String type = contentType(bytes);
                if (type == null) {
                    throw new IOException("Answer is neither JPEG nor PNG");
                }
                write(file, bytes);
                failedAt.remove(name);
                return new Image(bytes, type);
            } catch (IOException e) {
                failedAt.put(name, System.currentTimeMillis());
                System.err.println("Card image " + name + " not available: " + e.getMessage());
                return null;
            }
        }
    }

    private static Image read(Path file) {
        try {
            byte[] bytes = Files.readAllBytes(file);
            String type = contentType(bytes);
            return type == null ? null : new Image(bytes, type);
        } catch (NoSuchFileException e) {
            return null;
        } catch (IOException e) {
            System.err.println("Cannot read cached image " + file + ": " + e.getMessage());
            return null;
        }
    }

    /** Writes to a temporary file first and then renames it, so nobody ever reads half an image. */
    private void write(Path file, byte[] bytes) throws IOException {
        Files.createDirectories(dir);
        Path tmp = Files.createTempFile(dir, file.getFileName().toString(), ".tmp");
        try {
            Files.write(tmp, bytes);
            try {
                Files.move(tmp, file, StandardCopyOption.ATOMIC_MOVE, StandardCopyOption.REPLACE_EXISTING);
            } catch (AtomicMoveNotSupportedException e) {
                Files.move(tmp, file, StandardCopyOption.REPLACE_EXISTING);
            }
        } finally {
            Files.deleteIfExists(tmp);
        }
    }

    /** Recognises the image type by its first bytes ("magic number"); null for anything else. */
    static String contentType(byte[] b) {
        if (b.length > 3 && (b[0] & 0xFF) == 0xFF && (b[1] & 0xFF) == 0xD8 && (b[2] & 0xFF) == 0xFF) {
            return "image/jpeg";
        }
        if (b.length > 8 && (b[0] & 0xFF) == 0x89 && b[1] == 'P' && b[2] == 'N' && b[3] == 'G') {
            return "image/png";
        }
        return null;
    }
}
