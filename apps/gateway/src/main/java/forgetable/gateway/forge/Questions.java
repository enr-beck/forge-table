package forgetable.gateway.forge;

import forge.game.card.CardView;
import forgetable.gateway.protocol.CardNameFormat;
import forgetable.gateway.protocol.CardState;
import forgetable.gateway.protocol.ChoiceOption;
import forgetable.gateway.protocol.ReplyValue;
import forgetable.gateway.protocol.RequestPayload;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.function.Function;

/**
 * Builds the kinds of question the protocol knows (yes/no, choose, order, arrange, distribute) and checks the replies:
 * index range and counts, no game rules. Which of Forge's calls becomes which question is up to RequestMapper.
 */
final class Questions {

    /**
     * A question ready to be sent.
     *
     * @param payload  what the browser gets
     * @param convert  reply -> Java object for Forge; throws IllegalArgumentException for an invalid reply
     * @param fallback answer used when the player does not reply in time or disconnects
     */
    record Prepared(RequestPayload payload, Function<ReplyValue, Object> convert, Object fallback) {}

    /**
     * What a choice offers.
     *
     * @param items      Forge's own objects; a reply names them by index
     * @param display    text for an item, null (or returning null) = the usual one, see ChoiceOptions
     * @param sourceId   the card the options belong to, null = none
     * @param unplayable indices of the options shown greyed out
     * @param nameFormat for a list of card names: which of them belong to the player's format, else null
     */
    record Options(
            List<Object> items,
            Function<Object, String> display,
            Integer sourceId,
            List<Integer> unplayable,
            CardNameFormat nameFormat) {

        static Options of(List<Object> items, Function<Object, String> display) {
            return new Options(items, display, null, List.of(), null);
        }
    }

    /**
     * An amount to divide among targets.
     *
     * @param source the card it comes from, null = none
     * @param least  smallest amount Forge accepts per target; Forge leaves checking it to the dialog
     * @param split  the numbers of a combat damage split, null for anything else
     */
    record Division(
            CardView source,
            String text,
            int total,
            int least,
            boolean maySkip,
            List<Object> targets,
            CombatDamageSplit split) {}

    private final ViewProjector projector;

    Questions(ViewProjector projector) {
        this.projector = projector;
    }

    Prepared confirm(String title, String text, List<Integer> cardIds, List<String> labels, boolean defaultYes) {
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

    /** A choice between options; without an answer as few as allowed, the first ones. Null would crash Forge. */
    Prepared choose(String text, int min, int max, Options options, Function<List<Object>, Object> result) {
        List<Object> items = options.items();
        List<ChoiceOption> shown = new ArrayList<>();
        for (Object o : items) {
            shown.add(projector
                    .options()
                    .option(
                            o,
                            options.display() == null ? null : options.display().apply(o)));
        }
        return new Prepared(
                new RequestPayload.Choose(
                        null,
                        text,
                        min,
                        max,
                        shown,
                        options.sourceId(),
                        projector.options().shownForChoice(items),
                        options.nameFormat(),
                        options.unplayable()),
                reply -> result.apply(picked(reply, items, min, max)),
                result.apply(new ArrayList<>(items.subList(0, Math.min(min, items.size())))));
    }

    /** The items the reply's indices stand for, in the reply's order. */
    private static List<Object> picked(ReplyValue reply, List<Object> items, int min, int max) {
        List<Object> picked = new ArrayList<>();
        for (int i : indices(reply, items.size(), min, max)) {
            picked.add(items.get(i));
        }
        return picked;
    }

    Prepared order(
            String title,
            String text,
            int min,
            int max,
            List<Object> items,
            boolean simultaneous,
            Function<List<Object>, Object> result) {
        List<ChoiceOption> options = new ArrayList<>();
        for (Object o : items) {
            options.add(projector.options().option(o, null));
        }
        return new Prepared(
                new RequestPayload.Order(
                        title, text, min, max, options, projector.options().shownCards(items), simultaneous),
                reply -> result.apply(picked(reply, items, min, max)),
                // Without an answer: as few as allowed, in the given order. Null would crash Forge.
                result.apply(new ArrayList<>(items.subList(0, Math.min(min, items.size())))));
    }

    /**
     * Scry: only the cards in {@code movable} go to the browser, never the rest of the library or its size.
     * Forge wants the whole library back and reads the movable cards at its start as "top" and those at its
     * end as "bottom" (PlayerControllerHuman.arrangeForMove). Without an answer the library stays as it is;
     * null would crash Forge.
     */
    Prepared arrange(String text, List<CardView> library, List<CardView> movable, boolean toTop, boolean toBottom) {
        List<CardState> cards = new ArrayList<>();
        for (CardView c : movable) {
            cards.add(projector.cardStates().card(c));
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

    /** An amount to divide; fallback = the answer used when the player does not reply. */
    Prepared distribute(Division d, Object fallback, Function<List<Integer>, Object> result) {
        List<ChoiceOption> options = new ArrayList<>();
        for (Object o : d.targets()) {
            options.add(projector.options().option(o, null));
        }
        return new Prepared(
                new RequestPayload.Distribute(
                        null,
                        d.text(),
                        d.source() == null ? null : projector.cardId(d.source()),
                        d.total(),
                        d.least(),
                        d.maySkip(),
                        options,
                        d.split() == null ? null : d.split().lethalPerTarget(),
                        d.split() == null ? null : d.split().suggest(d.total())),
                reply -> {
                    List<Integer> amounts = as(reply, ReplyValue.Amounts.class).amounts();
                    if (amounts == null) {
                        if (!d.maySkip()) {
                            throw new IllegalArgumentException("This request cannot be skipped");
                        }
                        return null;
                    }
                    checkAmounts(amounts, d);
                    return result.apply(amounts);
                },
                fallback);
    }

    private static void checkAmounts(List<Integer> amounts, Division d) {
        if (amounts.size() != d.targets().size()) {
            throw new IllegalArgumentException("Expected " + d.targets().size() + " amounts, got " + amounts.size());
        }
        // long, because an int starts again from below after about 2.1 billion: huge amounts could then
        // add up to the total. Forge does not check the amounts again.
        long sum = 0;
        for (Integer n : amounts) {
            if (n == null || n < d.least() || n > d.total()) {
                throw new IllegalArgumentException("Each amount must be between " + d.least() + " and " + d.total());
            }
            sum += n;
        }
        if (sum != d.total()) {
            throw new IllegalArgumentException("Amounts must add up to " + d.total() + ", got " + sum);
        }
    }

    // ------------------------------------------------------------------ reply checks

    static List<Integer> indices(ReplyValue reply, int size, int min, int max) {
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

    static <T extends ReplyValue> T as(ReplyValue reply, Class<T> type) {
        if (!type.isInstance(reply)) {
            throw new IllegalArgumentException("Expected reply kind "
                    + type.getSimpleName().toLowerCase() + ", got "
                    + (reply == null ? "null" : reply.getClass().getSimpleName().toLowerCase()));
        }
        return type.cast(reply);
    }

    /** Forge's text for this player (ViewProjector.text), never null. */
    String text(Object o) {
        return o == null ? "" : projector.text(o.toString());
    }
}
