package forgetable.gateway.protocol;

import java.util.List;
import java.util.Map;

/**
 * Forge's statistics of a deck (phase 075), main deck and commander together. Mirrors DeckAnalysis in messages.ts.
 * averageManaValue is without lands; curve = cards by mana value 0 to 7 and "8 or more" (9 steps); manaSymbols = coloured
 * symbols in the costs and landSources = lands that make a colour, both by W, U, B, R, G, C; uncastable = cards the deck
 * cannot pay for with its colours; points = Forge's lines for formats with a points list, or null.
 */
public record DeckAnalysis(
        int cards,
        int lands,
        double averageManaValue,
        List<CurveStep> curve,
        Map<String, Integer> manaSymbols,
        Map<String, Integer> landSources,
        List<String> uncastable,
        String points) {

    /** Cards of one mana value: permanents, and instants and sorceries. */
    public record CurveStep(int permanents, int spells) {}
}
