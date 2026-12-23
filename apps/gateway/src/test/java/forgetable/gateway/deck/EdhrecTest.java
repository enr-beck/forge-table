package forgetable.gateway.deck;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import forgetable.gateway.Config;
import forgetable.gateway.forge.ForgeBootstrap;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.attribute.FileTime;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

/**
 * Suggestions from EDHREC for commanders Forge has no data for (phase 083). The answers are invented, in the shape
 * Forge's own tool reads; the real site is never asked.
 */
class EdhrecTest {

    private static final String JEDIT_PAGE = """
            {"container": {"json_dict": {"cardlists": [
              {"header": "High Synergy Cards", "cardviews": [
                {"name": "Leonin Skyhunter", "num_decks": 60, "potential_decks": 100},
                {"name": "Fable of the Mirror-Breaker // Reflection of Kiki-Jiki", "num_decks": 99, "potential_decks": 100}]},
              {"header": "Lands", "cardviews": [
                {"name": "Plains", "num_decks": 100, "potential_decks": 100},
                {"name": "Seaside Haven", "num_decks": 80, "potential_decks": 100},
                {"name": "Leonin Skyhunter", "num_decks": 60, "potential_decks": 100}]}]}}}
            """;

    @TempDir
    Path folder;

    private final List<String> asked = new ArrayList<>();
    /** What the site answers; null = it does not. */
    private String answer = JEDIT_PAGE;

    @BeforeAll
    static void forge() {
        ForgeBootstrap.init(Config.forgeAssetsDir());
    }

    @AfterEach
    void noWebsite() {
        CommanderSuggestions.useWebsite(null);
    }

    /** A new one stands for a gateway started again: only the folder stays. */
    private Edhrec edhrec() {
        return new Edhrec(folder, Duration.ofDays(30), url -> {
            asked.add(url);
            if (answer == null) {
                throw new IOException("HTTP 403");
            }
            return answer;
        });
    }

    @Test
    void namesBecomeAddresses() {
        assertEquals("yuriko-the-tigers-shadow", Edhrec.slug("Yuriko, the Tiger's Shadow"));
        assertEquals("eowyn-shieldmaiden", Edhrec.slug("Éowyn, Shieldmaiden"));
        assertEquals("atraxa-praetors-voice", Edhrec.slug("Atraxa, Praetors' Voice"));
        assertEquals("modok-evil-intellect", Edhrec.slug("M.O.D.O.K., Evil Intellect"));
        assertEquals("etc-passwd", Edhrec.slug("../../etc/passwd"));
    }

    @Test
    void cardsComeFromTheSiteOnlyWhenForgeHasNone() {
        CommanderSuggestions.useWebsite(edhrec());
        CommanderSuggestions.Suggestions s =
                CommanderSuggestions.forDeck(List.of("Jedit Ojanen"), List.of(), "Commander");
        assertEquals(List.of("https://json.edhrec.com/pages/commanders/jedit-ojanen.json"), asked);
        assertEquals(List.of("Jedit Ojanen"), s.commanders());
        assertEquals(List.of("https://edhrec.com/commanders/jedit-ojanen"), s.sources());
        // The most played first; without the basic land and the red card, which Forge does not allow with Jedit.
        assertEquals(
                List.of("Seaside Haven", "Leonin Skyhunter"),
                CardSearch.search("", "", "Commander", s, 0, 10, null, false).cards().stream()
                        .map(c -> c.name())
                        .toList());
        assertTrue(
                s.decks().containsKey("Fable of the Mirror-Breaker"), s.decks().toString());

        CommanderSuggestions.forDeck(List.of("Krenko, Mob Boss"), List.of(), "Commander");
        CommanderSuggestions.forDeck(List.of("Lightning Bolt"), List.of(), "Commander");
        CommanderSuggestions.forDeck(List.of("Jedit Ojanen"), List.of(), "Oathbreaker");
        assertEquals(1, asked.size(), asked.toString());
    }

    @Test
    void anAnswerIsKeptOverARestartAndRenewedWhenItIsOld() throws IOException {
        Edhrec first = edhrec();
        first.cardsFor("Jedit Ojanen");
        first.cardsFor("Jedit Ojanen");
        Edhrec.Page kept = edhrec().cardsFor("Jedit Ojanen");
        assertEquals(1, asked.size());
        assertTrue(kept.cards().containsKey("Seaside Haven"));

        Path file = folder.resolve("jedit-ojanen.json");
        Files.setLastModifiedTime(file, FileTime.from(Instant.now().minus(Duration.ofDays(31))));
        answer = null;
        assertEquals(kept, edhrec().cardsFor("Jedit Ojanen")); // the site does not answer: the old one
        assertEquals(2, asked.size());
        answer = JEDIT_PAGE;
        edhrec().cardsFor("Jedit Ojanen");
        assertEquals(3, asked.size());
        assertTrue(Files.getLastModifiedTime(file)
                .toInstant()
                .isAfter(Instant.now().minus(Duration.ofDays(1))));
    }

    @Test
    void aFailureMeansNoDataAndIsNotRepeatedAtOnce() {
        for (String broken : new String[] {null, "<html>", "{}", "{\"cardlists\": [{\"cardviews\": [{}]}]}"}) {
            asked.clear();
            answer = broken;
            Edhrec site = edhrec();
            assertNull(site.cardsFor("Jedit Ojanen"));
            assertNull(site.cardsFor("Jedit Ojanen"));
            assertEquals(1, asked.size());
        }
        CommanderSuggestions.useWebsite(edhrec());
        CommanderSuggestions.Suggestions s =
                CommanderSuggestions.forDeck(List.of("Jedit Ojanen"), List.of(), "Commander");
        assertEquals(List.of("Jedit Ojanen"), s.withoutData());
        assertEquals(List.of(), s.sources());
        assertFalse(s.decks().isEmpty()); // the cards of the same colours
    }
}
