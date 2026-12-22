package forgetable.gateway.deck;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.List;
import org.junit.jupiter.api.Test;

class DeckTextTest {

    @Test
    void parsesCountsNamesCommentsAndSideboard() {
        String text = """
                # comment
                4 Lightning Bolt
                2x Goblin Guide
                Mountain
                1 Shock (M21) 159

                Sideboard:
                3 Pyroblast
                """;
        DeckText.Parsed p = DeckText.parse(text);
        assertEquals(
                List.of(
                        new DeckText.Entry(4, "Lightning Bolt"),
                        new DeckText.Entry(2, "Goblin Guide"),
                        new DeckText.Entry(1, "Mountain"),
                        new DeckText.Entry(1, "Shock")),
                p.main());
        assertEquals(List.of(new DeckText.Entry(3, "Pyroblast")), p.sideboard());
    }

    @Test
    void readsTheCommanderSection() {
        DeckText.Parsed p = DeckText.parse("99 Mountain\nCommander:\n1 Krenko, Mob Boss\nSideboard\n1 Shock");
        assertEquals(List.of(new DeckText.Entry(99, "Mountain")), p.main());
        assertEquals(List.of(new DeckText.Entry(1, "Krenko, Mob Boss")), p.commander());
        assertEquals(List.of(new DeckText.Entry(1, "Shock")), p.sideboard());
        assertTrue(p.isCommanderDeck());
        assertFalse(DeckText.parse("60 Mountain").isCommanderDeck());
    }

    @Test
    void readsTheSignatureSpellSection() {
        // Phase 043: an Oathbreaker deck's signature spell has a section of its own in the text.
        DeckText.Parsed p = DeckText.parse(
                "58 Mountain\nCommander\n1 Chandra, Torch of Defiance\nSignature Spell:\n1 Lightning Bolt");
        assertEquals(List.of(new DeckText.Entry(1, "Chandra, Torch of Defiance")), p.commander());
        assertEquals(List.of(new DeckText.Entry(1, "Lightning Bolt")), p.signatureSpell());
        assertTrue(p.isCommanderDeck());
        assertTrue(DeckText.parse("signature spell\n1 Lightning Bolt").isCommanderDeck());
    }

    @Test
    void keepsCommasAndApostrophesInNames() {
        DeckText.Parsed p = DeckText.parse("1 Jace, the Mind Sculptor\n2 Akroma's Memorial");
        assertEquals("Jace, the Mind Sculptor", p.main().get(0).name());
        assertEquals("Akroma's Memorial", p.main().get(1).name());
    }

    @Test
    void readsASingleSlashBetweenNameHalvesAsForgesDoubleSlash() {
        DeckText.Parsed p = DeckText.parse(
                "1 Roaring Furnace / Steaming Sauna (DSK) 230\n1 Fire // Ice\n1 Summon: Choco/Mog\n1 SP//dr, Piloted by Peni");
        assertEquals("Roaring Furnace // Steaming Sauna", p.main().get(0).name());
        assertEquals("Fire // Ice", p.main().get(1).name());
        assertEquals("Summon: Choco/Mog", p.main().get(2).name());
        assertEquals("SP//dr, Piloted by Peni", p.main().get(3).name());
    }

    @Test
    void rejectsZeroCount() {
        assertThrows(IllegalArgumentException.class, () -> DeckText.parse("0 Mountain"));
    }
}
