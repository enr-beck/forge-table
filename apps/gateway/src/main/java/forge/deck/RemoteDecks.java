package forge.deck;

import java.io.IOException;
import java.net.URI;
import java.net.URISyntaxException;
import java.util.List;
import java.util.Locale;

/**
 * Forge's readers for deck pages (Moxfield, Archidekt, TappedOut, MTGGoldfish): name and card list behind a link. Our
 * class, not Forge's.
 *
 * <p>Forge's own entry points do not fit: DeckUrlLoader.load also writes the deck into Forge's folder and gives up at the
 * first unknown card, loadImportText leaves out the deck's name. So this class picks the reader itself.
 *
 * <p>Java note: the readers are "package-private" (no {@code public}), visible only to classes in the same package. That
 * is why this one class lives in Forge's package (like PaymentInfo): no patch to vendor/forge, and if Forge renames
 * them, the build fails instead of the feature.
 */
public final class RemoteDecks {

    /** The page's deck name and Forge's text: "Main", "Commander" and "Sideboard" lines, cards as "4 Name [SET] 12". */
    public record Page(String name, String text) {}

    private RemoteDecks() {}

    /**
     * Loads the page (up to 45 seconds). The readers take only the deck's id from the link and ask fixed addresses of
     * their site, so a link cannot send the gateway anywhere else.
     */
    public static Page load(String link) throws IOException {
        String url = link.contains("://") ? link : "https://" + link;
        // No decks to compare with: Forge then leaves the name as it is.
        DeckUrlProvider.RemoteDeck deck = readerFor(host(url)).load(url, List.of());
        return new Page(deck.name(), deck.importText());
    }

    private static DeckUrlProvider readerFor(String host) throws IOException {
        return switch (host.startsWith("www.") ? host.substring(4) : host) {
            case "moxfield.com" -> new MoxfieldDeckUrlProvider();
            case "archidekt.com" -> new ArchidektDeckUrlProvider();
            case "tappedout.net" -> new TappedOutDeckUrlProvider();
            case "mtggoldfish.com" -> new MtgGoldfishDeckUrlProvider();
            default -> throw new IOException("Only links to Moxfield, Archidekt, TappedOut and MTGGoldfish work.");
        };
    }

    private static String host(String url) throws IOException {
        try {
            String host = new URI(url).getHost();
            if (host != null) {
                return host.toLowerCase(Locale.ROOT);
            }
        } catch (URISyntaxException e) {
            // The same answer as for a link without a host.
        }
        throw new IOException("This is not a link to a deck.");
    }
}
