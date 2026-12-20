package forgetable.gateway.images;

import forge.ImageKeys;
import forge.StaticData;
import forge.card.CardDb;
import forge.card.CardEdition;
import forge.item.PaperCard;
import forge.util.ImageUtil;
import java.util.Date;

/**
 * Forge image key of a card -> image key of the same card in a regular printing, for the client's
 * "Standard card art" setting: no Secret Lair, promo, showcase or other special versions.
 *
 * "Regular" is Forge's own art preference {@code LATEST_ART_CORE_EXPANSIONS_REPRINT_ONLY} (the newest
 * released printing from a core, expansion or reprint set, in the set's regular frame). Only the picture changes:
 * the game keeps the printing from the deck, so both players still play exactly the same card.
 */
public final class StandardArt {

    private static final CardDb.CardArtPreference PREFERENCE =
            CardDb.CardArtPreference.LATEST_ART_CORE_EXPANSIONS_REPRINT_ONLY;

    /** Image key suffixes after "c:name|set|art" (back face, specialize faces); kept as they are. */
    private static final String[] FACE_SUFFIXES = {
        ImageKeys.BACKFACE_POSTFIX,
        ImageKeys.SPECFACE_W,
        ImageKeys.SPECFACE_U,
        ImageKeys.SPECFACE_B,
        ImageKeys.SPECFACE_R,
        ImageKeys.SPECFACE_G,
    };

    private StandardArt() {}

    /**
     * The image key of a regular printing of this card, or the key itself if it already is one, if
     * Forge knows no regular printing, or if it is no card key (tokens keep the art of their set).
     */
    public static String keyFor(String key) {
        if (key == null || !key.startsWith(ImageKeys.CARD_PREFIX)) {
            return key;
        }
        String suffix = "";
        String base = key;
        for (String s : FACE_SUFFIXES) {
            if (key.endsWith(s)) {
                suffix = s;
                base = key.substring(0, key.length() - s.length());
                break;
            }
        }
        PaperCard card = ImageUtil.getPaperCardFromImageKey(base);
        if (card == null || card.getRules().getType().isBasicLand() || isRegular(card)) {
            // Basic lands keep their art: full-art and other basics are part of regular sets too.
            return key;
        }
        // Released sets only: Forge also knows sets that are announced but not out yet.
        PaperCard regular = newestRegular(card.getName(), true);
        if (regular == null) {
            regular = newestRegular(card.getName(), false);
        }
        if (regular == null) {
            return key; // e.g. a card that only ever appeared in special products
        }
        return regular.getImageKey(false) + suffix;
    }

    /**
     * The regular printing (see {@link #isRegular}) from the newest set, lowest art index first; null if there is none.
     * Every printing is looked at, not only the first art of the newest set (CardDb.getCardFromEditions): in many sets
     * that one is a showcase or borderless version, and then an older regular printing was never found.
     */
    private static PaperCard newestRegular(String name, boolean releasedOnly) {
        Date now = new Date();
        PaperCard best = null;
        Date bestDate = null;
        for (PaperCard print : StaticData.instance().getCommonCards().getAllCards(name)) {
            CardEdition edition = StaticData.instance().getEditions().get(print.getEdition());
            if (edition == null || (releasedOnly && edition.getDate().after(now)) || !isRegular(print)) {
                continue;
            }
            Date date = edition.getDate();
            boolean newer = best == null
                    || date.after(bestDate)
                    || (date.equals(bestDate) && print.getArtIndex() < best.getArtIndex());
            if (newer) {
                best = print;
                bestDate = date;
            }
        }
        return best;
    }

    /**
     * A core, expansion or reprint set, and in Forge's words a "traditional frame print" there: not one of
     * the set's borderless, showcase or other special versions.
     */
    private static boolean isRegular(PaperCard card) {
        CardEdition edition = StaticData.instance().getEditions().get(card.getEdition());
        return PREFERENCE.acceptsSetType(edition)
                && StaticData.instance().getCommonCards().isTraditionalFramePrint(card);
    }
}
