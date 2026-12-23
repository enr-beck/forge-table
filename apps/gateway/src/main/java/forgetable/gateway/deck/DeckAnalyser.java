package forgetable.gateway.deck;

import forge.card.CardRules;
import forge.deck.CardPool;
import forge.deck.CommanderBracketCalculator;
import forge.deck.Deck;
import forge.deck.DeckManaBase;
import forge.deck.DeckSection;
import forge.deck.DeckStatistics;
import forge.item.PaperCard;
import forgetable.gateway.protocol.DeckAnalysis;
import forgetable.gateway.protocol.DeckBracket;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * Forge's numbers about a deck (phase 075): the statistics of its deck editor (DeckStatistics), the colours the deck can
 * make (DeckManaBase) and the Commander bracket (CommanderBracketCalculator). Requires ForgeBootstrap.init().
 */
public final class DeckAnalyser {

    private DeckAnalyser() {}

    public static DeckAnalysis analyse(Deck deck) {
        DeckStatistics stats = DeckStatistics.fromDeck(deck);
        List<DeckAnalysis.CurveStep> curve = new ArrayList<>();
        for (int i = 0; i < DeckStatistics.CURVE_BUCKETS; i++) {
            curve.add(new DeckAnalysis.CurveStep(stats.permanentCurve[i], stats.spellCurve[i]));
        }
        Map<String, Integer> symbols = new LinkedHashMap<>();
        Map<String, Integer> sources = new LinkedHashMap<>();
        for (int i = 0; i < DeckStatistics.COLOR_COUNT; i++) {
            symbols.put(DeckStatistics.COLOR_SYMBOLS[i], stats.pips[i]);
            sources.put(DeckStatistics.COLOR_SYMBOLS[i], stats.landSources[i]);
        }
        return new DeckAnalysis(
                stats.totalCards,
                stats.landCount,
                Math.round(stats.averageCmc * 100) / 100.0,
                curve,
                symbols,
                sources,
                uncastable(deck),
                stats.pointsSummary);
    }

    /**
     * The cards none of whose costs the deck can pay with the colours it makes. Not DeckManaBase.uncastable: that one
     * also lists cards Forge's AI cannot play, whatever they cost.
     */
    private static List<String> uncastable(Deck deck) {
        CardPool cards = new CardPool();
        cards.addAll(deck.getMain());
        if (deck.has(DeckSection.Commander)) {
            cards.addAll(deck.get(DeckSection.Commander));
        }
        byte colors = DeckManaBase.availableColors(cards);
        List<String> names = new ArrayList<>();
        for (Map.Entry<PaperCard, Integer> card : cards) {
            CardRules rules = card.getKey().getRules();
            String name = card.getKey().getName();
            if (!rules.getType().isLand() && !rules.canCastWithAvailable(colors) && !names.contains(name)) {
                names.add(name);
            }
        }
        return names;
    }

    /** Forge's lowest fitting Commander bracket with its reasons; null for a deck without a commander. */
    public static DeckBracket bracket(Deck deck) {
        if (!GameModes.hasCommander(deck)) {
            return null;
        }
        CommanderBracketCalculator.Result result = CommanderBracketCalculator.calculate(deck);
        return new DeckBracket(result.getBracket(), result.toExplanation());
    }
}
