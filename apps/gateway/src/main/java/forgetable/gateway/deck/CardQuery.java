package forgetable.gateway.deck;

import forge.card.CardRules;
import forge.card.ICardFace;
import forge.item.PaperCard;
import forge.item.PaperCardPredicates;
import forge.itemmanager.AdvancedSearchParser;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.function.Predicate;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * The text typed into the deck editor's card search. With at least one of Forge's search shortcuts in it
 * ("t:goblin mv&lt;=2 -c:r", phase 070) every word has to match; "or" (or "|"), "-" (or "not"), brackets and quotes
 * work as in Forge's own search field. What a shortcut means is up to Forge (AdvancedSearchParser). Any other text is
 * one phrase to find in name, type line or rules text. Requires ForgeBootstrap.init().
 *
 * <p>Only the words are linked here, not by Forge's SFilterUtil: that one cannot read a search still being typed
 * ("t:elf or") and has no room for our keyword search (see {@link #keyword}).
 */
final class CardQuery {

    /** A bracket, a bar or one word up to the next of them; quotes keep words together ({@code o:"draw a card"}). */
    private static final Pattern PART = Pattern.compile("[()|]|(?:[^\\s()|\"]|\"[^\"]*\"?)+");

    /** Arena's short form for the mana value, which Forge does not know: m:1, m>=4. */
    private static final Pattern ARENA_MANA = Pattern.compile("^m(?=[:=<>!])");

    private static final Pattern KEYWORD = Pattern.compile("^(?:kw|keyword)(:|=|!=)(.+)$");

    private final List<String> parts = new ArrayList<>();
    private int next = 0;
    private final List<String> plainWords = new ArrayList<>();
    private boolean shortcuts = false;
    private boolean aboutPrinting = false;

    private final boolean germanNames;
    private final Predicate<PaperCard> filter;
    private final String nameStart;

    /**
     * text = lower case, without spaces at its ends (CardSearch.normalise); germanNames = plain words are looked for in
     * the German card names too (phase 081).
     */
    CardQuery(String text, boolean germanNames) {
        this.germanNames = germanNames;
        Matcher m = PART.matcher(text);
        while (m.find()) {
            String part = m.group();
            if (part.length() > 1 && part.startsWith("-")) {
                parts.add("-");
                part = part.substring(1);
            }
            parts.add(part);
        }
        Predicate<PaperCard> all = null;
        while (next < parts.size()) {
            all = and(all, readOr());
            next++; // a closing bracket without an opening one
        }
        filter = shortcuts && all != null ? all : card -> containsPhrase(card.getRules(), text);
        nameStart = shortcuts ? String.join(" ", plainWords) : text;
    }

    boolean matches(PaperCard card) {
        return filter.test(card);
    }

    /** Cards whose name starts with this are listed first; "" = no such text. */
    String nameStart() {
        return nameStart;
    }

    /** True if the answer depends on the printing (set, rarity), so other printings of a card may match too. */
    boolean aboutPrinting() {
        return aboutPrinting;
    }

    // The read… methods return null where nothing (more) is typed yet; such a gap is left out.

    private Predicate<PaperCard> readOr() {
        Predicate<PaperCard> either = readAnd();
        while (nextIs("or") || nextIs("|")) {
            next++;
            Predicate<PaperCard> other = readAnd();
            if (either == null) {
                either = other;
            } else if (other != null) {
                either = either.or(other);
            }
        }
        return either;
    }

    private Predicate<PaperCard> readAnd() {
        Predicate<PaperCard> all = null;
        while (next < parts.size() && !nextIs("or") && !nextIs("|") && !nextIs(")")) {
            if (nextIs("and")) {
                next++;
            } else {
                all = and(all, readOne());
            }
        }
        return all;
    }

    private Predicate<PaperCard> readOne() {
        if (nextIs("-") || nextIs("not")) {
            next++;
            boolean nothingYet = next == parts.size() || nextIs("or") || nextIs("|") || nextIs(")") || nextIs("and");
            Predicate<PaperCard> not = nothingYet ? null : readOne();
            return not == null ? null : not.negate();
        }
        if (nextIs("(")) {
            next++;
            Predicate<PaperCard> inside = readOr();
            if (nextIs(")")) {
                next++;
            }
            return inside;
        }
        return word(parts.get(next++).replace("\"", ""));
    }

    private boolean nextIs(String part) {
        return next < parts.size() && parts.get(next).equals(part);
    }

    private static Predicate<PaperCard> and(Predicate<PaperCard> a, Predicate<PaperCard> b) {
        if (a == null || b == null) {
            return a == null ? b : a;
        }
        return a.and(b);
    }

    private Predicate<PaperCard> word(String typed) {
        String word = ARENA_MANA.matcher(typed).replaceFirst("mv");
        Predicate<CardRules> rules = keyword(word);
        if (rules == null) {
            rules = AdvancedSearchParser.parseAdvancedRulesToken(word);
        }
        if (rules != null) {
            shortcuts = true;
            return PaperCardPredicates.fromRules(rules);
        }
        Predicate<PaperCard> printing = AdvancedSearchParser.parseAdvancedPaperCardToken(word);
        if (printing != null) {
            shortcuts = true;
            aboutPrinting = true;
            return printing;
        }
        plainWords.add(word);
        return card -> containsPhrase(card.getRules(), word);
    }

    /**
     * kw:flying, or null if the word is no keyword search. Forge has this shortcut too, but never finds anything: it
     * compares the typed text in lower case with its keywords in upper case ("Flying"). Remove this method when
     * DeckEditorTest.forgeStillFindsNoKeywordInTheSearch fails.
     */
    private static Predicate<CardRules> keyword(String word) {
        Matcher m = KEYWORD.matcher(word);
        if (!m.matches()) {
            return null;
        }
        String wanted = m.group(2);
        Predicate<CardRules> has = rules -> {
            for (ICardFace face : rules.getAllFaces()) {
                for (String keyword : face.getKeywords()) {
                    if (keyword.toLowerCase(Locale.ROOT).startsWith(wanted)) {
                        return true;
                    }
                }
            }
            return false;
        };
        return m.group(1).equals("!=") ? has.negate() : has;
    }

    private boolean containsPhrase(CardRules rules, String phrase) {
        return phrase.isEmpty()
                || (germanNames && GermanNames.anyFace(rules, name -> name.contains(phrase)))
                || rules.getName().toLowerCase(Locale.ROOT).contains(phrase)
                || rules.getType().toString().toLowerCase(Locale.ROOT).contains(phrase)
                || (rules.getOracleText() != null
                        && rules.getOracleText().toLowerCase(Locale.ROOT).contains(phrase));
    }
}
