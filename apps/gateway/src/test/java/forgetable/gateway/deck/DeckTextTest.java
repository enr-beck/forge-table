package forgetable.gateway.deck;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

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
    void keepsCommasAndApostrophesInNames() {
        DeckText.Parsed p = DeckText.parse("1 Jace, the Mind Sculptor\n2 Akroma's Memorial");
        assertEquals("Jace, the Mind Sculptor", p.main().get(0).name());
        assertEquals("Akroma's Memorial", p.main().get(1).name());
    }

    @Test
    void rejectsZeroCount() {
        assertThrows(IllegalArgumentException.class, () -> DeckText.parse("0 Mountain"));
    }
}
