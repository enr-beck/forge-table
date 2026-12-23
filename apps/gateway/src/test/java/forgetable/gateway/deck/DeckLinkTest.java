package forgetable.gateway.deck;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import forgetable.gateway.Config;
import forgetable.gateway.forge.ForgeBootstrap;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.net.URLConnection;
import java.net.URLStreamHandler;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.CopyOnWriteArrayList;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

/**
 * Decks from links (phase 075): Forge's readers with invented answers of the deck sites. Every https address opened in
 * this test run is answered from SITES, so nothing goes to the real sites.
 */
class DeckLinkTest {

    private static final Map<String, String> SITES = new ConcurrentHashMap<>();
    private static final List<String> ASKED = new CopyOnWriteArrayList<>();

    @BeforeAll
    static void fakeSites() {
        ForgeBootstrap.init(Config.forgeAssetsDir());
        // Java allows this once per run: it decides who opens an address of a protocol. null = Java's own way.
        URL.setURLStreamHandlerFactory(protocol -> protocol.equals("https") ? new FakeSites() : null);
    }

    @BeforeEach
    void clear() {
        SITES.clear();
        ASKED.clear();
    }

    @Test
    void moxfieldGivesNameMainDeckSideboardAndCommander() throws IOException {
        SITES.put("https://api.moxfield.com/v2/decks/all/abc-123", """
                {"name": "Goblins!", "format": "commander",
                 "commanders": {"Krenko, Mob Boss": {"quantity": 1, "card": {"name": "Krenko, Mob Boss", "set": "ddt", "cn": "52"}}},
                 "mainboard": {"Mountain": {"quantity": 98, "card": {"name": "Mountain", "set": "m11", "cn": "242"}},
                               "Fable": {"quantity": 1, "card": {"name": "Fable of the Mirror-Breaker // Reflection of Kiki-Jiki", "set": "neo", "cn": "141"}}},
                 "sideboard": {"No Such Card": {"quantity": 2, "card": {"name": "No Such Card"}}}}
                """);
        DeckLink.Loaded deck = DeckLink.load(" https://www.moxfield.com/decks/abc-123?tab=x ");
        assertEquals("Goblins!", deck.name());
        assertEquals("""
                98 Mountain
                1 Fable of the Mirror-Breaker

                Sideboard
                2 No Such Card

                Commander
                1 Krenko, Mob Boss
                """, deck.text());
    }

    @Test
    void archidektTappedOutAndMtgGoldfishWorkToo() throws IOException {
        SITES.put("https://archidekt.com/api/decks/42/", """
                {"name": "Burn", "deckFormat": 1, "categories": [{"name": "Maybeboard", "includedInDeck": false}],
                 "cards": [
                  {"quantity": 4, "categories": ["Instant"], "card": {"collectorNumber": "149", "edition": {"editioncode": "m11"}, "oracleCard": {"name": "Lightning Bolt"}}},
                  {"quantity": 1, "categories": ["Maybeboard"], "card": {"oracleCard": {"name": "Shock"}}},
                  {"quantity": 20, "categories": ["Land"], "card": {"oracleCard": {"name": "Mountain"}}}]}
                """);
        assertEquals(
                "4 Lightning Bolt\n20 Mountain\n",
                DeckLink.load("archidekt.com/decks/42/burn").text());

        SITES.put("https://tappedout.net/mtg-decks/my-burn/", """
                <title>My Burn (Modern MTG Deck)</title>
                <textarea id="mtga-textarea">About
                Name My Burn

                Deck
                4x Lightning Bolt (M11) 149
                20x Mountain (M11) 242

                Sideboard
                2x Smash to Smithereens (ORI) 163
                </textarea>
                """);
        DeckLink.Loaded tapped = DeckLink.load("https://tappedout.net/mtg-decks/my-burn/");
        assertEquals("My Burn", tapped.name());
        assertEquals("4 Lightning Bolt\n20 Mountain\n\nSideboard\n2 Smash to Smithereens\n", tapped.text());

        SITES.put("https://www.mtggoldfish.com/deck/7", "<title>Red Deck - Original Deck</title>");
        SITES.put("https://www.mtggoldfish.com/deck/download/7", "4 Lightning Bolt\n20 Mountain\n\n2 Shock\n");
        assertEquals(
                "4 Lightning Bolt\n20 Mountain\n\nSideboard\n2 Shock\n",
                DeckLink.load("https://www.mtggoldfish.com/deck/7#paper").text());
    }

    @Test
    void otherAddressesAreNeverAsked() {
        for (String link : List.of(
                "https://example.com/decks/abc",
                "https://moxfield.com.example.com/decks/abc",
                "https://moxfield.com@example.com/decks/abc",
                "http://localhost:8080/decks/moxfield.com",
                "file:///etc/passwd",
                "not a link",
                "")) {
            IOException e = assertThrows(IOException.class, () -> DeckLink.load(link), link);
            assertTrue(e.getMessage().contains("link"), link + ": " + e.getMessage());
        }
        assertEquals(List.of(), ASKED);
    }

    @Test
    void aMissingOrEmptyDeckGivesAReason() {
        IOException missing =
                assertThrows(IOException.class, () -> DeckLink.load("https://moxfield.com/decks/private"));
        assertTrue(missing.getMessage().contains("404"), missing.getMessage());
        SITES.put("https://api.moxfield.com/v2/decks/all/empty", "{\"name\": \"Empty\", \"mainboard\": {}}");
        assertThrows(IOException.class, () -> DeckLink.load("https://moxfield.com/decks/empty"));
    }

    /** Answers from SITES, everything else with 404. */
    private static final class FakeSites extends URLStreamHandler {
        @Override
        protected URLConnection openConnection(URL url) {
            ASKED.add(url.toString());
            String body = SITES.get(url.toString());
            return new HttpURLConnection(url) {
                @Override
                public int getResponseCode() {
                    return body == null ? 404 : 200;
                }

                @Override
                public InputStream getInputStream() {
                    return new ByteArrayInputStream(body.getBytes(StandardCharsets.UTF_8));
                }

                @Override
                public void connect() {
                    // Nothing to connect to.
                }

                @Override
                public void disconnect() {
                    // Nothing was connected.
                }

                @Override
                public boolean usingProxy() {
                    return false;
                }
            };
        }
    }
}
