package forgetable.gateway.forge;

import forge.game.GameLog;
import forge.game.GameLogEntry;
import forge.game.GameLogEntryType;
import forge.game.GameLogVerbosity;
import forge.game.card.CardView;
import forgetable.gateway.protocol.LogEntry;
import forgetable.gateway.protocol.ServerMessage;
import java.util.ArrayList;
import java.util.List;
import java.util.Set;
import java.util.function.Function;
import java.util.function.UnaryOperator;

/**
 * Forge's game log for one player (phase 036). Each call to {@link #update} looks at the entries Forge added since
 * the last call and returns them filtered for this player, or null when there is nothing new.
 * <p>
 * Forge writes its log to be read by every player (face-down cards appear as "Morph" or "Face-down card (H3)").
 * We still check each entry with Forge's visibility: the card link only for a card this player may see, and an
 * entry is left out if its card is hidden from this player and the text names that card. Lines about a cast that was
 * broken off are left out for everybody ({@link #isBrokenOffCast}). Each entry is judged once,
 * when it is new; a reconnect gets the same lines again ({@link #all}), without the ids of cards hidden since.
 */
final class GameLogFeed {

    /** Forge's default detail level for its log pane (preference DEV_LOG_ENTRY_TYPE): no phase steps, no mana. */
    private static final Set<GameLogEntryType> SHOWN = GameLogVerbosity.MEDIUM.getIncludedTypes();

    /** The card's id if this player may see it, else null (ViewProjector.visibleCardId). */
    private final Function<CardView, Integer> visibleCardId;
    /** Forge's text without the ids of hidden cards (ViewProjector.text). */
    private final UnaryOperator<String> textForPlayer;

    /** The log looked at last; another one means another game. */
    private GameLog log;
    /** Forge's entries looked at so far, in Forge's order (to notice an undo that shortened the log). */
    private final List<GameLogEntry> seen = new ArrayList<>();
    /** What this player got for each of them; null = left out. Same length as seen. */
    private final List<LogEntry> sent = new ArrayList<>();

    GameLogFeed(Function<CardView, Integer> visibleCardId, UnaryOperator<String> textForPlayer) {
        this.visibleCardId = visibleCardId;
        this.textForPlayer = textForPlayer;
    }

    /**
     * The new entries of this game's log for this player, or null if there are none. reset is true for the first
     * message of a game and when Forge's undo took back entries this player already has.
     * synchronized: Forge's threads and the seat's thread send states at the same time; one at a time here.
     */
    synchronized ServerMessage.GameLogMessage update(GameLog current) {
        if (current == null) {
            return null;
        }
        boolean reset = false;
        if (current != log) {
            log = current;
            seen.clear();
            sent.clear();
            reset = true;
        }
        List<GameLogEntry> entries = current.getAllEntries();
        int same = samePrefix(entries);
        if (same < seen.size()) {
            seen.subList(same, seen.size()).clear();
            sent.subList(same, sent.size()).clear();
            reset = true;
        }
        List<LogEntry> added = new ArrayList<>();
        for (GameLogEntry e : entries.subList(same, entries.size())) {
            LogEntry shown = filter(e);
            seen.add(e);
            sent.add(shown);
            if (shown != null) {
                added.add(shown);
            }
        }
        if (reset) {
            return new ServerMessage.GameLogMessage(true, kept());
        }
        return added.isEmpty() ? null : new ServerMessage.GameLogMessage(false, added);
    }

    /** The whole log as this player got it so far (after a reconnect), or null before the first game. */
    synchronized ServerMessage.GameLogMessage all() {
        return log == null ? null : new ServerMessage.GameLogMessage(true, kept());
    }

    private List<LogEntry> kept() {
        List<LogEntry> out = new ArrayList<>();
        for (int i = 0; i < sent.size(); i++) {
            LogEntry e = sent.get(i);
            if (e != null) {
                out.add(asOfNow(e, seen.get(i).sourceCard()));
            }
        }
        return out;
    }

    /** An earlier line sent again: a card hidden meanwhile has another id now, which the line must not tell. */
    private LogEntry asOfNow(LogEntry e, CardView card) {
        boolean sameId = e.cardId() != null && e.cardId().equals(visibleCardId.apply(card));
        return new LogEntry(e.kind(), textForPlayer.apply(e.text()), sameId ? e.cardId() : null);
    }

    /** How many of the entries looked at so far are still the first ones of Forge's log (same objects). */
    private int samePrefix(List<GameLogEntry> entries) {
        int n = Math.min(seen.size(), entries.size());
        int i = 0;
        while (i < n && seen.get(i) == entries.get(i)) {
            i++;
        }
        return i;
    }

    /** The entry as this player may see it, or null if it is left out. */
    private LogEntry filter(GameLogEntry e) {
        if (e.type() == null
                || !SHOWN.contains(e.type())
                || e.message() == null
                || e.message().isBlank()
                || isBrokenOffCast(e)) {
            return null;
        }
        CardView card = e.sourceCard();
        Integer cardId = card == null ? null : visibleCardId.apply(card);
        if (card != null && cardId == null && namesHiddenCard(e.message(), card)) {
            return null;
        }
        if (cardId != null && CardIds.isSubstitute(cardId) && namesHiddenCard(e.message(), card)) {
            // Turned face down since Forge wrote the line, which still names it: the link would say which one it is.
            cardId = null;
        }
        return new LogEntry(kind(e.type()), textForPlayer.apply(e.message()), cardId);
    }

    /**
     * Whether the entry is about a spell or ability that did not get onto the stack, e.g. "Shock (63) - [AI did not
     * cast, no legal targets]". It names a card that may still be in a hand, but Forge does not pass the card along, so
     * there is nothing to check with Forge's visibility. Everything that does get onto the stack comes with its card.
     */
    private static boolean isBrokenOffCast(GameLogEntry e) {
        return e.type() == GameLogEntryType.STACK_ADD && e.sourceCard() == null;
    }

    /** Whether the text contains a name of this (hidden) card: its current face or its other face (face down). */
    private static boolean namesHiddenCard(String text, CardView card) {
        List<String> names = new ArrayList<>();
        names.add(card.getName());
        if (card.getCurrentState() != null) {
            names.add(card.getCurrentState().getName());
        }
        if (card.getAlternateState() != null) {
            names.add(card.getAlternateState().getName());
        }
        for (String name : names) {
            if (name != null && !name.isBlank() && text.contains(name)) {
                return true;
            }
        }
        return false;
    }

    /** Forge's enum name in camel case: STACK_ADD -> "stackAdd". */
    static String kind(GameLogEntryType type) {
        String[] parts = type.name().toLowerCase().split("_");
        StringBuilder sb = new StringBuilder(parts[0]);
        for (int i = 1; i < parts.length; i++) {
            sb.append(Character.toUpperCase(parts[i].charAt(0))).append(parts[i].substring(1));
        }
        return sb.toString();
    }
}
