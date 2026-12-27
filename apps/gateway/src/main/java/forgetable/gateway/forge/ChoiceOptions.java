package forgetable.gateway.forge;

import forge.card.MagicColor;
import forge.game.GameEntityView;
import forge.game.card.CardView;
import forge.game.player.PlayerView;
import forge.game.spellability.SpellAbilityView;
import forge.game.zone.ZoneType;
import forge.gamemodes.match.AbstractGuiGame;
import forge.player.AbilityChoice;
import forgetable.gateway.protocol.CardState;
import forgetable.gateway.protocol.ChoiceOption;
import forgetable.gateway.protocol.EntityRef;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/** The options of Forge's questions (cards, players, abilities, texts, ...) as ONE player may read them. */
final class ChoiceOptions {

    private final AbstractGuiGame gui;
    private final CardVisibility visibility;
    private final CardStates cards;

    ChoiceOptions(AbstractGuiGame gui, CardVisibility visibility, CardStates cards) {
        this.gui = gui;
        this.visibility = visibility;
        this.cards = cards;
    }

    /** A choice option for any object Forge offers (cards, players, abilities, strings, ...). */
    ChoiceOption option(Object o, String displayOverride) {
        if (o instanceof CardView c) {
            String label = displayOverride != null
                    ? displayOverride
                    : visibility.mayView(c) ? c.getCurrentState().getName() : null;
            return new ChoiceOption(visibility.mayView(c) ? visibility.text(label) : null, visibility.cardRef(c));
        }
        if (o instanceof PlayerView p) {
            return new ChoiceOption(
                    displayOverride != null ? displayOverride : p.getName(), EntityRef.player(p.getId()));
        }
        if (o instanceof SpellAbilityView sa) {
            return new ChoiceOption(
                    visibility.text(displayOverride != null ? displayOverride : sa.toString()),
                    sa.getHostCard() == null ? null : visibility.cardRef(sa.getHostCard()));
        }
        if (o instanceof GameEntityView e) {
            return new ChoiceOption(displayOverride != null ? displayOverride : e.getName(), null);
        }
        if (o instanceof MagicColor.Color color) {
            // Forge's colour choices (PlayerControllerHuman.chooseColor, chooseColors) offer the colours themselves;
            // without a label of our own the option would read like the enum constant ("WHITE").
            return new ChoiceOption(
                    displayOverride != null ? displayOverride : color.getTranslatedName(), null, color.getShortName());
        }
        String label = visibility.text(displayOverride != null ? displayOverride : String.valueOf(o));
        return new ChoiceOption(label, null, o instanceof String type ? basicLandMana(type) : null);
    }

    /**
     * The mana symbol of a basic land type (phase 056): Forge's type choices (chooseSomeType) offer the types as
     * plain strings, Forge's own type names ("Plains", …, not translated), and Forge's MagicColor.Color knows which
     * colour each basic land type belongs to. Null for every other string.
     */
    private static String basicLandMana(String type) {
        for (MagicColor.Color color : MagicColor.Color.values()) {
            if (type.equals(color.getBasicLandType())) {
                return color.getShortName();
            }
        }
        return null;
    }

    /**
     * The details of the cards among a choice's options that are not part of the state (library, sideboard), if
     * Forge shows them to this player: for a reveal it does so only for the time of the choice. Other options
     * (players, abilities, texts, cards in the state or hidden) are skipped.
     */
    List<CardState> shownCards(List<?> options) {
        Map<Integer, CardState> shown = new LinkedHashMap<>();
        for (Object o : options) {
            if (o instanceof CardView c && !visibility.listed(c) && visibility.mayView(c)) {
                shown.putIfAbsent(visibility.cardId(c), cards.card(c));
            }
        }
        return List.copyOf(shown.values());
    }

    /**
     * For a choice between options: {@link #shownCards}, plus the card whose modes or abilities are the options
     * (e.g. Windcrag Siege: "Mardu" or "Jeskai"), so the client can show its text beside them. While such a card is
     * cast or enters it lies on the stack, and the state has no details of cards there.
     */
    List<CardState> shownForChoice(List<?> options) {
        Map<Integer, CardState> shown = new LinkedHashMap<>();
        for (CardState c : shownCards(options)) {
            shown.put(c.id(), c);
        }
        for (Object o : options) {
            CardView host = o instanceof SpellAbilityView sa ? sa.getHostCard() : null;
            if (host != null && !detailsInState(host) && visibility.mayView(host)) {
                shown.putIfAbsent(visibility.cardId(host), cards.card(host));
            }
        }
        return List.copyOf(shown.values());
    }

    private boolean detailsInState(CardView c) {
        return visibility.listed(c) && c.getZone() != ZoneType.Stack;
    }

    /** Which of the abilities Forge offers for one card this player cannot play now, see AbilityChoice. */
    List<Integer> unplayableAbilities(List<?> abilities) {
        return AbilityChoice.unplayable(gui.getGameController(), abilities);
    }

    /** An offered ability's text with its mana cost where Forge's text has none, see AbilityChoice; else null. */
    String abilityWithManaCost(Object ability) {
        return AbilityChoice.withManaCost(gui.getGameController(), ability);
    }
}
