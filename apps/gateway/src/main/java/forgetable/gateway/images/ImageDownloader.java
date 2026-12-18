package forgetable.gateway.images;

import java.io.IOException;

/**
 * Downloads one image. An interface (a list of methods without code) so that tests can plug in a
 * fake that never touches the network; production uses {@link ScryfallDownloader}.
 */
public interface ImageDownloader {

    /** The image bytes; throws IOException for any HTTP error, timeout or oversized answer. */
    byte[] download(String url) throws IOException, InterruptedException;
}
