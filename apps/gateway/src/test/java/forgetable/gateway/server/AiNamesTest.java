package forgetable.gateway.server;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import forge.StaticData;
import forge.card.CardRules;
import forge.item.PaperCard;
import forgetable.gateway.Config;
import forgetable.gateway.deck.ForgeDecks;
import forgetable.gateway.forge.CardColors;
import forgetable.gateway.forge.ForgeBootstrap;
import java.util.ArrayList;
import java.util.List;
import java.util.Random;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;

class AiNamesTest {

    @BeforeAll
    static void forge() {
        ForgeBootstrap.init(Config.forgeAssetsDir());
    }

    @Test
    void everyColourCombinationHasNames() {
        for (int mask = 0; mask < 32; mask++) {
            StringBuilder key = new StringBuilder();
            for (int i = 0; i < 5; i++) {
                if ((mask & (1 << i)) != 0) {
                    key.append("WUBRG".charAt(i));
                }
            }
            assertTrue(AiNames.CARDS.containsKey(key.toString()), "no names for \"" + key + "\"");
        }
    }

    /** Forge's card database knows every name as a legendary creature or planeswalker of exactly these colours. */
    @Test
    void namesAreLegendsOfTheirColours() {
        List<String> wrong = new ArrayList<>();
        AiNames.CARDS.forEach((colors, names) -> {
            for (String name : names) {
                PaperCard card = StaticData.instance().getCommonCards().getCard(name);
                if (card == null) {
                    wrong.add(name + ": unknown card");
                    continue;
                }
                CardRules rules = card.getRules();
                boolean legend = rules.getType().isPlaneswalker()
                        || rules.getType().isLegendary() && rules.getType().isCreature();
                String actual = CardColors.letters(rules.getColorIdentity());
                if (!legend || !actual.equals(colors)) {
                    wrong.add(name + ": " + rules.getType() + ", colours " + actual + " instead of " + colors);
                }
            }
        });
        assertEquals(List.of(), wrong);
    }

    @Test
    void nameFitsTheDeck() {
        List<String> red = AiNames.CARDS.get("R").stream()
                .map(n -> AiNames.shortName(n) + " (AI)")
                .toList();
        String name = AiNames.forDeck(ForgeDecks.fromText("AI", "20 Mountain\n4 Lightning Bolt"), new Random(1));
        assertTrue(red.contains(name), name);
        assertEquals("Krenko", AiNames.shortName("Krenko, Mob Boss"));
        assertEquals("Gideon Jura", AiNames.shortName("Gideon Jura"));
    }
}
