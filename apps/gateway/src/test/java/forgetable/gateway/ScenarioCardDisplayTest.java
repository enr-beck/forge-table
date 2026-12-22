package forgetable.gateway;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.fasterxml.jackson.databind.JsonNode;
import java.util.ArrayList;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;

/**
 * Phases 067 and 068: frame colours (CardFrame), the halves of split and adventure cards, and the cards a permanent
 * holds in exile, all as Forge reports them. Reads only the first state; nobody acts.
 */
@ExtendWith(TestSeed.class)
class ScenarioCardDisplayTest {

    @Test
    void framesHalvesAndExiledCards() throws Exception {
        try (Scenario s = Scenario.start("card-display")) {
            JsonNode me = s.me();
            // Frames: gold for a multicoloured card, split for a hybrid one, a land in its mana's colours.
            assertEquals(
                    "M",
                    card(me, "battlefield", "Sprouting Thrinax")
                            .path("frameColors")
                            .asText());
            assertEquals(
                    "RW",
                    sorted(card(me, "battlefield", "Boros Reckoner")
                            .path("frameColors")
                            .asText()));
            assertEquals(
                    "UW",
                    sorted(card(me, "battlefield", "Azorius Guildgate")
                            .path("frameColors")
                            .asText()));
            assertEquals(
                    "U", card(me, "battlefield", "Island").path("frameColors").asText());
            assertEquals(
                    "C", card(me, "battlefield", "Sol Ring").path("frameColors").asText());

            // A split card: both halves with their own cost and colour, the frame split between them.
            JsonNode fireIce = card(me, "hand", "Fire // Ice");
            assertEquals("split", fireIce.path("layout").asText(), fireIce.toString());
            assertEquals(List.of("Fire", "Ice"), names(fireIce.path("parts")));
            assertEquals("{1}{R}", fireIce.path("parts").get(0).path("manaCost").asText());
            assertEquals("R", fireIce.path("parts").get(0).path("frameColors").asText());
            assertEquals("RU", sorted(fireIce.path("frameColors").asText()));

            // An adventure card: the card itself first, then its adventure.
            JsonNode borrower = card(me, "hand", "Brazen Borrower");
            assertEquals("adventure", borrower.path("layout").asText(), borrower.toString());
            assertEquals(List.of("Brazen Borrower", "Petty Theft"), names(borrower.path("parts")));

            // Banisher Priest names both cards it exiled; the face-down one is in the AI's exile as a hidden card.
            JsonNode priest = card(me, "battlefield", "Banisher Priest");
            List<Integer> exiled = new ArrayList<>();
            priest.path("exiledCardIds").forEach(id -> exiled.add(id.asInt()));
            assertEquals(2, exiled.size(), priest.toString());
            List<Integer> inExile = new ArrayList<>();
            s.opponent().path("exile").forEach(c -> inExile.add(c.path("id").asInt()));
            assertTrue(inExile.containsAll(exiled), "exiled ids not in the exile zone: " + exiled + " " + inExile);
            assertTrue(card(me, "battlefield", "Island").path("exiledCardIds").isEmpty());
            s.assertNoCrash();
        }
    }

    private static JsonNode card(JsonNode player, String zone, String name) {
        for (JsonNode c : player.path(zone)) {
            if (name.equals(c.path("name").asText())) {
                return c;
            }
        }
        throw new AssertionError(name + " not in " + zone + ": " + player.path(zone));
    }

    private static List<String> names(JsonNode parts) {
        List<String> out = new ArrayList<>();
        parts.forEach(p -> out.add(p.path("name").asText()));
        return out;
    }

    /** Letters in alphabetical order: Forge's colour order is not what this test is about. */
    private static String sorted(String letters) {
        char[] chars = letters.toCharArray();
        java.util.Arrays.sort(chars);
        return new String(chars);
    }
}
