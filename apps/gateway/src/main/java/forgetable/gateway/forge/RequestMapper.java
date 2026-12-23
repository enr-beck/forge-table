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
import forgetable.gateway.protocol.CardNameFormat;
import forgetable.gateway.protocol.CardState;
import forgetable.gateway.protocol.ChoiceOption;
import forgetable.gateway.protocol.ReplyValue;
import forgetable.gateway.protocol.RequestPayload;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.function.Function;

/**
 * Translates Forge's blocking GUI calls (those that wait for an answer) into protocol
 * requests, and the browser's reply back into exactly the Java object Forge expects.
 *
 * Replies refer to options by index; we map indices back to the very objects Forge offered.
 * Only protocol checks happen here (index range, counts) – no game rules. Where Forge leaves checking an
 * answer to its desktop dialog, that check is repeated here (see {@link CombatDamageSplit}).
 */
final class RequestMapper {

    /**
     * A prepared request.
     *
     * @param payload  what the browser gets
     * @param convert  reply -> Java object for Forge; throws IllegalArgumentException for an invalid reply
     * @param fallback answer used when the player does not reply in time or disconnects
     */
    record Prepared(RequestPayload payload, Function<ReplyValue, Object> convert, Object fallback) {}

    private final ViewProjector projector;
    /** The narrowest format of this player's own deck for lists of card names (ChoiceFormat); null = none. */
    private final GameFormat nameFormat;

    RequestMapper(ViewProjector projector) {
        this(projector, null);
    }

    RequestMapper(ViewProjector projector, GameFormat nameFormat) {
        this.projector = projector;
        this.nameFormat = nameFormat;
    }

    /**
     * Returns the request for a blocking method, or null if the method needs no question
     * (then use {@link #immediateAnswer}).
     */
    @SuppressWarnings("unchecked")
    Prepared prepare(ProtocolMethod method, Object[] a) {
        switch (method) {
            case confirm: {
                // (CardView card, String question, boolean defaultYes, List<String> options)
                CardView card = (CardView) a[0];
                List<String> labels = (List<String>) a[3];
                boolean defaultYes = (Boolean) a[2];
                return confirm(
                        null,
                        (String) a[1],
                        card == null ? List.of() : List.of(projector.cardId(card)),
                        labels,
                        defaultYes);
            }
            case showConfirmDialog: {
                // (String message, String title, String yes, String no, boolean defaultYes)
                List<String> labels = new ArrayList<>();
                labels.add((String) a[2]);
                labels.add((String) a[3]);
                return confirm((String) a[1], (String) a[0], List.of(), labels, (Boolean) a[4]);
            }
            case showOptionDialog: {
                // (String message, String title, FSkinProp icon, List<String> options, int defaultOption)
                List<String> options = (List<String>) a[3];
                List<ChoiceOption> opts = new ArrayList<>();
                for (String s : options) {
                    opts.add(new ChoiceOption(projector.text(s), null));
                }
                int def = (Integer) a[4];
                return new Prepared(
                        new RequestPayload.Choose(
                                projector.text((String) a[1]),
                                text(a[0]),
                                1,
                                1,
                                opts,
                                null,
                                List.of(),
                                null,
                                List.of()),
                        reply -> indices(reply, options.size(), 1, 1).get(0),
                        def);
            }
            case showInputDialog: {
                // (String message, String title, FSkinProp icon, String initial, List<String> options, boolean numeric)
                List<String> suggestions = a[4] == null ? List.of() : List.copyOf((List<String>) a[4]);
                return new Prepared(
                        new RequestPayload.Input(
                                projector.text((String) a[1]), text(a[0]), (String) a[3], (Boolean) a[5], suggestions),
                        reply -> as(reply, ReplyValue.Text.class).text(),
                        null);
            }
            case getChoices: {
                // (String message, int min, int max, List<T> choices, List<T> selected, FSerializableFunction display)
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
                    return cardNames(text(a[0]), min, max, choices, display);
                }
                return choose(null, text(a[0]), min, max, choices, display, picked -> picked);
            }
            case chooseSingleEntityForEffect: {
                // (String title, List<GameEntityView> options, DelayedReveal reveal, boolean optional)
                List<Object> options = (List<Object>) a[1];
                boolean optional = (Boolean) a[3];
                return choose(
                        null,
                        text(a[0]),
                        optional ? 0 : 1,
                        1,
                        options,
                        null,
                        picked -> picked.isEmpty() ? null : picked.get(0));
            }
            case chooseEntitiesForEffect: {
                // (String title, List<GameEntityView> options, int min, int max, DelayedReveal reveal)
                return choose(
                        null, text(a[0]), (Integer) a[2], (Integer) a[3], (List<Object>) a[1], null, picked -> picked);
            }
            case getAbilityToPlay: {
                // (CardView hostCard, List<SpellAbilityView> abilities, ITriggerEvent event)
                if (((List<Object>) a[1]).size() <= 1) {
                    return null; // nothing to choose, see immediateAnswer
                }
                CardView host = (CardView) a[0];
                String name = host == null ? "" : projector.option(host, null).label();
                // sourceId lets the client show the options next to the card (only if the player may see it)
                return choose(
                        null,
                        name == null ? "" : name,
                        0,
                        1,
                        (List<Object>) a[1],
                        projector::abilityWithManaCost,
                        picked -> picked.isEmpty() ? null : picked.get(0),
                        projector.visibleCardId(host),
                        // greyed out at the client: Forge's own "playable" test (cost affordable, targets there)
                        projector.unplayableAbilities((List<Object>) a[1]));
            }
            case order: {
                // (String title, String top, int remainingMin, int remainingMax, List source, List dest,
                //  CardView reference, boolean sideboarding, boolean showRememberCheckbox)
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
                return order(
                        projector.text((String) a[0]),
                        text(a[1]),
                        min,
                        max,
                        items,
                        simultaneous,
                        ordered -> new IGuiGame.OrderResult<>(ordered, false));
            }
            case manipulateCardList: {
                // (String title, Iterable<CardView> cards, Iterable<CardView> manipulable,
                //  boolean toTop, boolean toBottom, boolean toAnywhere)
                // cards = the whole library, manipulable = the ones the player looks at. "Anywhere" is offered as
                // top and bottom, too: the cards in between are unknown to the player (and no Forge call uses it).
                boolean toTop = (Boolean) a[3] || (Boolean) a[5];
                boolean toBottom = (Boolean) a[4] || (Boolean) a[5];
                List<CardView> movable = projector.onlyVisible((Iterable<CardView>) a[2]);
                if (movable.isEmpty() || (!toTop && !toBottom)) {
                    return null; // nothing to move, see immediateAnswer
                }
                return arrange(text(a[0]), list((Iterable<CardView>) a[1]), movable, toTop, toBottom);
            }
            case assignCombatDamage: {
                // (CardView attacker, List<CardView> blockers, int damage, GameEntityView defender,
                //  boolean overrideOrder, boolean maySkip)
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
                return distribute(attacker, "", total, maySkip, 0, targets, split, allOnFirst, amounts -> {
                    int tooLittle = split.firstShort(amounts);
                    if (tooLittle >= 0) {
                        String name =
                                projector.option(targets.get(tooLittle), null).label();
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
            case assignGenericAmount: {
                // (CardView source, Map<Object, Integer> targets, int amount, boolean atLeastOne, String label)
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
                return distribute(
                        source, amountText(source, a[4]), total, false, least, targets, null, restOnFirst, amounts -> {
                            Map<Object, Integer> result = new LinkedHashMap<>();
                            for (int i = 0; i < targets.size(); i++) {
                                result.put(targets.get(i), amounts.get(i));
                            }
                            return result;
                        });
            }
            case sideboard: {
                // (CardPool sideboard, CardPool main, String message) – between the games of a match (phase 012)
                List<PaperCard> main = ((CardPool) a[1]).toFlatList();
                List<PaperCard> side = a[0] == null ? List.of() : ((CardPool) a[0]).toFlatList();
                List<PaperCard> all = new ArrayList<>(main);
                all.addAll(side);
                return new Prepared(
                        new RequestPayload.Sideboard(
                                null,
                                text(a[2]),
                                DraftCards.of(main, projector.images()),
                                DraftCards.of(side, projector.images())),
                        reply -> {
                            List<PaperCard> newMain = new ArrayList<>();
                            for (int i : indices(reply, all.size(), 0, all.size())) {
                                newMain.add(all.get(i));
                            }
                            return newMain; // Forge checks the size and asks again if it does not fit
                        },
                        null); // no answer in time: Forge keeps the deck as it is
            }
            default:
                return null;
        }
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

    // ------------------------------------------------------------------ builders

    private Prepared confirm(
            String title, String text, List<Integer> cardIds, List<String> labels, boolean defaultYes) {
        String yes = labels != null && labels.size() > 0 ? labels.get(0) : null;
        String no = labels != null && labels.size() > 1 ? labels.get(1) : null;
        return new Prepared(
                new RequestPayload.Confirm(
                        projector.text(title),
                        text(text),
                        cardIds,
                        projector.text(yes),
                        projector.text(no),
                        defaultYes),
                reply -> as(reply, ReplyValue.Confirm.class).yes(),
                defaultYes);
    }

    private Prepared choose(
            String title,
            String text,
            int min,
            int max,
            List<Object> choices,
            Function<Object, String> display,
            Function<List<Object>, Object> result) {
        return choose(title, text, min, max, choices, display, result, null);
    }

    /**
     * A list of card names (Forge's chooseSingleCardFace): each name once, plus which names belong to the narrowest
     * format of this player's own deck, for the client's "only cards from Standard".
     */
    private Prepared cardNames(String text, int min, int max, List<Object> all, Function<Object, String> display) {
        List<Object> choices = ChoiceFormat.withoutRepeats(all);
        Prepared plain = choose(null, text, min, max, choices, display, picked -> picked);
        if (nameFormat == null || !(plain.payload() instanceof RequestPayload.Choose c)) {
            return plain;
        }
        CardNameFormat format = new CardNameFormat(nameFormat.getName(), ChoiceFormat.inFormat(nameFormat, choices));
        return new Prepared(
                new RequestPayload.Choose(
                        c.title(),
                        c.text(),
                        c.min(),
                        c.max(),
                        c.options(),
                        c.sourceId(),
                        c.shownCards(),
                        format,
                        c.unplayable()),
                plain.convert(),
                plain.fallback());
    }

    private Prepared choose(
            String title,
            String text,
            int min,
            int max,
            List<Object> choices,
            Function<Object, String> display,
            Function<List<Object>, Object> result,
            Integer sourceId) {
        return choose(title, text, min, max, choices, display, result, sourceId, List.of());
    }

    private Prepared choose(
            String title,
            String text,
            int min,
            int max,
            List<Object> choices,
            Function<Object, String> display,
            Function<List<Object>, Object> result,
            Integer sourceId,
            List<Integer> unplayable) {
        List<ChoiceOption> options = new ArrayList<>();
        for (Object o : choices) {
            options.add(projector.option(o, display == null ? null : display.apply(o)));
        }
        return new Prepared(
                new RequestPayload.Choose(
                        title, text, min, max, options, sourceId, projector.shownForChoice(choices), null, unplayable),
                reply -> {
                    List<Object> picked = new ArrayList<>();
                    for (int i : indices(reply, choices.size(), min, max)) {
                        picked.add(choices.get(i));
                    }
                    return result.apply(picked);
                },
                // Without an answer: as few as allowed, the first ones. Null would crash Forge, see order().
                result.apply(new ArrayList<>(choices.subList(0, Math.min(min, choices.size())))));
    }

    private Prepared order(
            String title,
            String text,
            int min,
            int max,
            List<Object> items,
            boolean simultaneous,
            Function<List<Object>, Object> result) {
        List<ChoiceOption> options = new ArrayList<>();
        for (Object o : items) {
            options.add(projector.option(o, null));
        }
        return new Prepared(
                new RequestPayload.Order(title, text, min, max, options, projector.shownCards(items), simultaneous),
                reply -> {
                    List<Object> ordered = new ArrayList<>();
                    for (int i : indices(reply, items.size(), min, max)) {
                        ordered.add(items.get(i));
                    }
                    return result.apply(ordered);
                },
                // Without an answer: as few as allowed, in the given order. Null would crash Forge.
                result.apply(new ArrayList<>(items.subList(0, Math.min(min, items.size())))));
    }

    /**
     * Scry: only the cards in {@code movable} go to the browser, never the rest of the library or its size.
     * Forge wants the whole library back and reads the movable cards at its start as "top" and those at its
     * end as "bottom" (PlayerControllerHuman.arrangeForMove). Without an answer the library stays as it is;
     * null would crash Forge.
     */
    private Prepared arrange(
            String text, List<CardView> library, List<CardView> movable, boolean toTop, boolean toBottom) {
        List<CardState> cards = new ArrayList<>();
        for (CardView c : movable) {
            cards.add(projector.card(c));
        }
        return new Prepared(
                new RequestPayload.Arrange(null, text, cards, toTop, toBottom),
                reply -> {
                    ReplyValue.Arrangement places = as(reply, ReplyValue.Arrangement.class);
                    return arranged(library, movable, places, toTop, toBottom);
                },
                library);
    }

    /** The whole list for Forge: cards for the top, then the untouched ones, then the cards for the bottom. */
    static <T> List<T> arranged(
            List<T> all, List<T> movable, ReplyValue.Arrangement places, boolean toTop, boolean toBottom) {
        if (places.top() == null || places.bottom() == null) {
            throw new IllegalArgumentException("Both places are needed, top and bottom");
        }
        if ((!toTop && !places.top().isEmpty())
                || (!toBottom && !places.bottom().isEmpty())) {
            throw new IllegalArgumentException("Cards may not go to this place");
        }
        List<Integer> both = new ArrayList<>(places.top());
        both.addAll(places.bottom());
        indices(new ReplyValue.Indices(both), movable.size(), movable.size(), movable.size());

        List<T> result = new ArrayList<>();
        for (int i : places.top()) {
            result.add(movable.get(i));
        }
        for (T card : all) {
            if (!movable.contains(card)) {
                result.add(card);
            }
        }
        for (int i : places.bottom()) {
            result.add(movable.get(i));
        }
        return result;
    }

    /**
     * least = smallest amount Forge accepts per target; Forge leaves checking it to the dialog.
     * split = the numbers of a combat damage split, null for anything else.
     */
    private Prepared distribute(
            CardView source,
            String text,
            int total,
            boolean maySkip,
            int least,
            List<Object> targets,
            CombatDamageSplit split,
            Object fallback,
            Function<List<Integer>, Object> result) {
        List<ChoiceOption> options = new ArrayList<>();
        for (Object o : targets) {
            options.add(projector.option(o, null));
        }
        return new Prepared(
                new RequestPayload.Distribute(
                        null,
                        text,
                        source == null ? null : projector.cardId(source),
                        total,
                        least,
                        maySkip,
                        options,
                        split == null ? null : split.lethalPerTarget(),
                        split == null ? null : split.suggest(total)),
                reply -> {
                    List<Integer> amounts = as(reply, ReplyValue.Amounts.class).amounts();
                    if (amounts == null) {
                        if (!maySkip) {
                            throw new IllegalArgumentException("This request cannot be skipped");
                        }
                        return null;
                    }
                    if (amounts.size() != targets.size()) {
                        throw new IllegalArgumentException(
                                "Expected " + targets.size() + " amounts, got " + amounts.size());
                    }
                    // long, because an int starts again from below after about 2.1 billion: huge amounts could then
                    // add up to the total. Forge does not check the amounts again.
                    long sum = 0;
                    for (Integer n : amounts) {
                        if (n == null || n < least || n > total) {
                            throw new IllegalArgumentException(
                                    "Each amount must be between " + least + " and " + total);
                        }
                        sum += n;
                    }
                    if (sum != total) {
                        throw new IllegalArgumentException("Amounts must add up to " + total + ", got " + sum);
                    }
                    return result.apply(amounts);
                },
                fallback);
    }

    // ------------------------------------------------------------------ reply checks

    private static List<Integer> indices(ReplyValue reply, int size, int min, int max) {
        List<Integer> list = as(reply, ReplyValue.Indices.class).indices();
        if (list == null || list.size() < min || list.size() > max) {
            throw new IllegalArgumentException("Choose between " + min + " and " + max + " options");
        }
        Set<Integer> seen = new HashSet<>();
        for (Integer i : list) {
            if (i == null || i < 0 || i >= size || !seen.add(i)) {
                throw new IllegalArgumentException("Invalid or duplicate index: " + i);
            }
        }
        return list;
    }

    private static <T extends ReplyValue> T as(ReplyValue reply, Class<T> type) {
        if (!type.isInstance(reply)) {
            throw new IllegalArgumentException("Expected reply kind "
                    + type.getSimpleName().toLowerCase() + ", got "
                    + (reply == null ? "null" : reply.getClass().getSimpleName().toLowerCase()));
        }
        return type.cast(reply);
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
            return text(label);
        }
        return Localizer.getInstance().getMessage("lbLAssignAmountForEffect", text(label), name);
    }

    /** Forge's text for this player (ViewProjector.text), never null. */
    private String text(Object o) {
        return o == null ? "" : projector.text(o.toString());
    }
}
