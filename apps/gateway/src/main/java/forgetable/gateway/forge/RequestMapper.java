package forgetable.gateway.forge;

import forge.deck.CardPool;
import forge.game.GameEntityView;
import forge.game.GameFormat;
import forge.game.card.CardView;
import forge.game.spellability.SpellAbilityView;
import forge.gamemodes.net.ProtocolMethod;
import forge.gui.interfaces.IGuiGame;
import forge.item.PaperCard;
import forge.util.Localizer;
import forgetable.gateway.draft.DraftCards;
import forgetable.gateway.forge.Questions.Division;
import forgetable.gateway.forge.Questions.Options;
import forgetable.gateway.forge.Questions.Prepared;
import forgetable.gateway.protocol.CardNameFormat;
import forgetable.gateway.protocol.ChoiceOption;
import forgetable.gateway.protocol.ReplyValue;
import forgetable.gateway.protocol.RequestPayload;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.function.Function;

/**
 * Translates Forge's blocking GUI calls (those that wait for an answer) into protocol
 * requests, and the browser's reply back into exactly the Java object Forge expects.
 *
 * Replies refer to options by index; Questions maps indices back to the very objects Forge offered and checks the
 * reply. Where Forge leaves checking an answer to its desktop dialog, that check is repeated here (see
 * {@link CombatDamageSplit}). The arguments of each call come as an array, in the order named above its method.
 */
final class RequestMapper {

    private final ViewProjector projector;
    private final Questions questions;
    /** The narrowest format of this player's own deck for lists of card names (ChoiceFormat); null = none. */
    private final GameFormat nameFormat;

    RequestMapper(ViewProjector projector) {
        this(projector, null);
    }

    RequestMapper(ViewProjector projector, GameFormat nameFormat) {
        this.projector = projector;
        this.questions = new Questions(projector);
        this.nameFormat = nameFormat;
    }

    /**
     * Returns the request for a blocking method, or null if the method needs no question
     * (then use {@link #immediateAnswer}).
     */
    Prepared prepare(ProtocolMethod method, Object[] a) {
        return switch (method) {
            case confirm -> confirm(a);
            case showConfirmDialog -> confirmDialog(a);
            case showOptionDialog -> optionDialog(a);
            case showInputDialog -> inputDialog(a);
            case getChoices -> choices(a);
            case chooseSingleEntityForEffect -> singleEntity(a);
            case chooseEntitiesForEffect -> entities(a);
            case getAbilityToPlay -> abilityToPlay(a);
            case order -> order(a);
            case manipulateCardList -> arrangeCards(a);
            case assignCombatDamage -> combatDamage(a);
            case assignGenericAmount -> genericAmount(a);
            case sideboard -> sideboard(a);
            default -> null;
        };
    }

    /**
     * Answer for a blocking call that needs no question. getAbilityToPlay with a single ability
     * returns it, as Forge's desktop GUI does (CMatchUI.getAbilityToPlay without a mouse event):
     * Forge asks this for every click and again for every spell cast (alternative costs), so asking
     * would mean two needless dialogs per spell. manipulateCardList without a card to move: all stay in place.
     */
    @SuppressWarnings("unchecked")
    static Object immediateAnswer(ProtocolMethod method, Object[] a) {
        if (method == ProtocolMethod.getAbilityToPlay) {
            List<Object> abilities = (List<Object>) a[1];
            return abilities.isEmpty() ? null : abilities.get(0);
        }
        if (method == ProtocolMethod.manipulateCardList) {
            return list((Iterable<Object>) a[1]);
        }
        return null;
    }

    /** confirm(CardView card, String question, boolean defaultYes, List<String> options) */
    @SuppressWarnings("unchecked")
    private Prepared confirm(Object[] a) {
        CardView card = (CardView) a[0];
        List<String> labels = (List<String>) a[3];
        boolean defaultYes = (Boolean) a[2];
        return questions.confirm(
                null, (String) a[1], card == null ? List.of() : List.of(projector.cardId(card)), labels, defaultYes);
    }

    /** showConfirmDialog(String message, String title, String yes, String no, boolean defaultYes) */
    private Prepared confirmDialog(Object[] a) {
        List<String> labels = new ArrayList<>();
        labels.add((String) a[2]);
        labels.add((String) a[3]);
        return questions.confirm((String) a[1], (String) a[0], List.of(), labels, (Boolean) a[4]);
    }

    /** showOptionDialog(String message, String title, FSkinProp icon, List<String> options, int defaultOption) */
    @SuppressWarnings("unchecked")
    private Prepared optionDialog(Object[] a) {
        List<String> options = (List<String>) a[3];
        List<ChoiceOption> opts = new ArrayList<>();
        for (String s : options) {
            opts.add(new ChoiceOption(projector.text(s), null));
        }
        int def = (Integer) a[4];
        return new Prepared(
                new RequestPayload.Choose(
                        projector.text((String) a[1]),
                        questions.text(a[0]),
                        1,
                        1,
                        opts,
                        null,
                        List.of(),
                        null,
                        List.of()),
                reply -> Questions.indices(reply, options.size(), 1, 1).get(0),
                def);
    }

    /**
     * showInputDialog(String message, String title, FSkinProp icon, String initial, List<String> options, boolean
     * numeric)
     */
    @SuppressWarnings("unchecked")
    private Prepared inputDialog(Object[] a) {
        List<String> suggestions = a[4] == null ? List.of() : List.copyOf((List<String>) a[4]);
        return new Prepared(
                new RequestPayload.Input(
                        projector.text((String) a[1]),
                        questions.text(a[0]),
                        (String) a[3],
                        (Boolean) a[5],
                        suggestions),
                reply -> Questions.as(reply, ReplyValue.Text.class).text(),
                null);
    }

    /**
     * getChoices(String message, int min, int max, List<T> choices, List<T> selected, FSerializableFunction display)
     */
    @SuppressWarnings("unchecked")
    private Prepared choices(Object[] a) {
        List<Object> choices = (List<Object>) a[3];
        Function<Object, String> display = (Function<Object, String>) a[5];
        int min = (Integer) a[1];
        int max = (Integer) a[2];
        if (min < 0) {
            // Forge's reveal(): getChoices(message, -1, -1, items) = nothing to choose, only show.
            min = 0;
            max = 0;
        }
        if (ChoiceFormat.areCardNames(choices)) {
            return cardNames(questions.text(a[0]), min, max, choices, display);
        }
        return questions.choose(questions.text(a[0]), min, max, Options.of(choices, display), picked -> picked);
    }

    /**
     * chooseSingleEntityForEffect(String title, List<GameEntityView> options, DelayedReveal reveal, boolean optional)
     */
    @SuppressWarnings("unchecked")
    private Prepared singleEntity(Object[] a) {
        List<Object> options = (List<Object>) a[1];
        boolean optional = (Boolean) a[3];
        return questions.choose(
                questions.text(a[0]),
                optional ? 0 : 1,
                1,
                Options.of(options, null),
                picked -> picked.isEmpty() ? null : picked.get(0));
    }

    /** chooseEntitiesForEffect(String title, List<GameEntityView> options, int min, int max, DelayedReveal reveal) */
    @SuppressWarnings("unchecked")
    private Prepared entities(Object[] a) {
        return questions.choose(
                questions.text(a[0]),
                (Integer) a[2],
                (Integer) a[3],
                Options.of((List<Object>) a[1], null),
                picked -> picked);
    }

    /** getAbilityToPlay(CardView hostCard, List<SpellAbilityView> abilities, ITriggerEvent event) */
    @SuppressWarnings("unchecked")
    private Prepared abilityToPlay(Object[] a) {
        List<Object> abilities = (List<Object>) a[1];
        if (abilities.size() <= 1) {
            return null; // nothing to choose, see immediateAnswer
        }
        CardView host = (CardView) a[0];
        String name = host == null ? "" : projector.options().option(host, null).label();
        Options options = new Options(
                abilities,
                projector.options()::abilityWithManaCost,
                // lets the client show the options next to the card (only if the player may see it)
                projector.visibleCardId(host),
                // greyed out at the client: Forge's own "playable" test (cost affordable, targets there)
                projector.options().unplayableAbilities(abilities),
                null);
        return questions.choose(
                name == null ? "" : name, 0, 1, options, picked -> picked.isEmpty() ? null : picked.get(0));
    }

    /**
     * order(String title, String top, int remainingMin, int remainingMax, List source, List dest, CardView reference,
     * boolean sideboarding, boolean showRememberCheckbox)
     */
    @SuppressWarnings("unchecked")
    private Prepared order(Object[] a) {
        List<Object> items = new ArrayList<>((List<Object>) a[4]);
        if (a[5] != null) {
            items.addAll((List<Object>) a[5]);
        }
        // Forge counts the cards that stay behind; a negative number means "any number" (surveil 2).
        int remainingMin = Math.max(0, (Integer) a[2]);
        int remainingMax = (Integer) a[3] < 0 ? items.size() : (Integer) a[3];
        int min = Math.max(0, items.size() - remainingMax);
        int max = Math.max(min, items.size() - remainingMin);
        // Forge offers "remember this order" only for simultaneous triggers (orderSimultaneousSa) and
        // replacement effects; only the first come as abilities (SpellAbilityView).
        boolean simultaneous = a.length > 8
                && Boolean.TRUE.equals(a[8])
                && !items.isEmpty()
                && items.stream().allMatch(i -> i instanceof SpellAbilityView);
        return questions.order(
                projector.text((String) a[0]),
                questions.text(a[1]),
                min,
                max,
                items,
                simultaneous,
                ordered -> new IGuiGame.OrderResult<>(ordered, false));
    }

    /**
     * manipulateCardList(String title, Iterable<CardView> cards, Iterable<CardView> manipulable, boolean toTop,
     * boolean toBottom, boolean toAnywhere)
     */
    @SuppressWarnings("unchecked")
    private Prepared arrangeCards(Object[] a) {
        // cards = the whole library, manipulable = the ones the player looks at. "Anywhere" is offered as
        // top and bottom, too: the cards in between are unknown to the player (and no Forge call uses it).
        boolean toTop = (Boolean) a[3] || (Boolean) a[5];
        boolean toBottom = (Boolean) a[4] || (Boolean) a[5];
        List<CardView> movable = projector.visibility().onlyVisible((Iterable<CardView>) a[2]);
        if (movable.isEmpty() || (!toTop && !toBottom)) {
            return null; // nothing to move, see immediateAnswer
        }
        return questions.arrange(questions.text(a[0]), list((Iterable<CardView>) a[1]), movable, toTop, toBottom);
    }

    /**
     * assignCombatDamage(CardView attacker, List<CardView> blockers, int damage, GameEntityView defender, boolean
     * overrideOrder, boolean maySkip)
     */
    @SuppressWarnings("unchecked")
    private Prepared combatDamage(Object[] a) {
        CardView attacker = (CardView) a[0];
        List<CardView> blockers = (List<CardView>) a[1];
        int total = (Integer) a[2];
        GameEntityView defender = (GameEntityView) a[3];
        boolean maySkip = (Boolean) a[5];
        CombatDamageSplit split = CombatDamageSplit.of(attacker, blockers, defender != null, (Boolean) a[4]);
        List<Object> targets = new ArrayList<>(blockers);
        if (split.defenderToo()) {
            targets.add(defender);
        }
        int blockerCount = blockers.size();
        // Without an answer everything goes to the first blocker, which is always allowed. Not null: Forge
        // reads that as "ask me again later", and with a player who is gone it would ask forever.
        Map<CardView, Integer> allOnFirst = Map.of(blockers.get(0), total);
        Division division = new Division(attacker, "", total, 0, maySkip, targets, split);
        return questions.distribute(division, allOnFirst, amounts -> {
            int tooLittle = split.firstShort(amounts);
            if (tooLittle >= 0) {
                String name =
                        projector.options().option(targets.get(tooLittle), null).label();
                throw new IllegalArgumentException((name == null ? "Target " + (tooLittle + 1) : name)
                        + " must get at least " + split.lethal().get(tooLittle) + " damage first");
            }
            // HashMap allows the null key, which Forge uses for "the defender".
            Map<CardView, Integer> result = new HashMap<>();
            for (int i = 0; i < targets.size(); i++) {
                CardView key = i < blockerCount ? (CardView) targets.get(i) : null;
                result.put(key, amounts.get(i));
            }
            return result;
        });
    }

    /**
     * assignGenericAmount(CardView source, Map<Object, Integer> targets, int amount, boolean atLeastOne, String label)
     */
    @SuppressWarnings("unchecked")
    private Prepared genericAmount(Object[] a) {
        List<Object> targets = new ArrayList<>(((Map<Object, Integer>) a[1]).keySet());
        int total = (Integer) a[2];
        int least = (Boolean) a[3] ? 1 : 0;
        // Without an answer each target gets its least and the first one the rest. Not null: Forge reads
        // every target's amount without checking (PlayerControllerHuman, dividing among targets).
        Map<Object, Integer> restOnFirst = new LinkedHashMap<>();
        for (Object target : targets) {
            restOnFirst.put(target, restOnFirst.isEmpty() ? total - least * (targets.size() - 1) : least);
        }
        CardView source = (CardView) a[0];
        Division division = new Division(source, amountText(source, a[4]), total, least, false, targets, null);
        return questions.distribute(division, restOnFirst, amounts -> {
            Map<Object, Integer> result = new LinkedHashMap<>();
            for (int i = 0; i < targets.size(); i++) {
                result.put(targets.get(i), amounts.get(i));
            }
            return result;
        });
    }

    /** sideboard(CardPool sideboard, CardPool main, String message) – between the games of a match (phase 012) */
    private Prepared sideboard(Object[] a) {
        List<PaperCard> main = ((CardPool) a[1]).toFlatList();
        List<PaperCard> side = a[0] == null ? List.of() : ((CardPool) a[0]).toFlatList();
        List<PaperCard> all = new ArrayList<>(main);
        all.addAll(side);
        return new Prepared(
                new RequestPayload.Sideboard(
                        null,
                        questions.text(a[2]),
                        DraftCards.of(main, projector.images()),
                        DraftCards.of(side, projector.images())),
                reply -> {
                    List<PaperCard> newMain = new ArrayList<>();
                    for (int i : Questions.indices(reply, all.size(), 0, all.size())) {
                        newMain.add(all.get(i));
                    }
                    return newMain; // Forge checks the size and asks again if it does not fit
                },
                null); // no answer in time: Forge keeps the deck as it is
    }

    /**
     * A list of card names (Forge's chooseSingleCardFace): each name once, plus which names belong to the narrowest
     * format of this player's own deck, for the client's "only cards from Standard".
     */
    private Prepared cardNames(String text, int min, int max, List<Object> all, Function<Object, String> display) {
        List<Object> names = ChoiceFormat.withoutRepeats(all);
        CardNameFormat format = nameFormat == null
                ? null
                : new CardNameFormat(nameFormat.getName(), ChoiceFormat.inFormat(nameFormat, names));
        return questions.choose(text, min, max, new Options(names, display, null, List.of(), format), picked -> picked);
    }

    private static <T> List<T> list(Iterable<T> items) {
        List<T> out = new ArrayList<>();
        items.forEach(out::add);
        return out;
    }

    /**
     * Forge's own dialog sentence for dividing an amount, e.g. "Assign damage by Death to Our Enemies" (the label is
     * only "damage", "counters", "shield" or "mana"); the bare label if there is no named source.
     */
    private String amountText(CardView source, Object label) {
        String name = source == null ? null : source.getName();
        if (name == null || name.isBlank()) {
            return questions.text(label);
        }
        return Localizer.getInstance().getMessage("lbLAssignAmountForEffect", questions.text(label), name);
    }
}
