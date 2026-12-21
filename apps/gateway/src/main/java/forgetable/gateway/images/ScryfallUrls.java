package forgetable.gateway.images;

import forge.ImageKeys;
import forge.StaticData;
import forge.card.CardEdition;
import forge.item.IPaperCard;
import forge.item.PaperCard;
import forge.localinstance.properties.ForgeConstants;
import forge.util.ImageUtil;

/**
 * Forge image key -> Scryfall image URL, using only Forge's own building blocks
 * ({@code ImageUtil.getScryfallDownloadUrl}, {@code getScryfallTokenDownloadUrl}, edition codes).
 *
 * This mirrors the Scryfall branch of Forge's {@code forge.util.ImageFetcher.fetchImage}, which we
 * cannot call directly: it must run on the GUI thread, skips keys it saw before (static sets that
 * are never cleared) and also tries Forge's own image server. Set codes, collector numbers, faces
 * (double-faced, meld, specialize) and token numbers all come from Forge's card database.
 */
public final class ScryfallUrls {

    /** Image key suffix -> the "face" argument Forge's URL builder expects. */
    private static final String[][] FACES = {
        {ImageKeys.BACKFACE_POSTFIX, "back"},
        {ImageKeys.SPECFACE_W, "white"},
        {ImageKeys.SPECFACE_U, "blue"},
        {ImageKeys.SPECFACE_B, "black"},
        {ImageKeys.SPECFACE_R, "red"},
        {ImageKeys.SPECFACE_G, "green"},
    };

    private ScryfallUrls() {}

    /** The Scryfall URL for a Forge image key ("c:…" card or "t:…" token), or null if there is none. */
    public static String forForgeKey(String key) {
        if (key == null || key.length() < 3) {
            return null;
        }
        if (key.startsWith(ImageKeys.CARD_PREFIX)) {
            return card(key);
        }
        if (key.startsWith(ImageKeys.TOKEN_PREFIX)) {
            return token(key);
        }
        return null; // icons, boosters, ...: not card faces
    }

    /**
     * The same picture as Scryfall's "art_crop": only the artwork, without frame and text. Done on the
     * finished URL because Forge's builder for tokens has no such option (the one for cards has).
     */
    static String artOnly(String url) {
        return url.replace("version=normal", "version=art_crop");
    }

    private static String card(String key) {
        String face = "";
        String base = key;
        for (String[] f : FACES) {
            if (key.endsWith(f[0])) {
                face = f[1];
                base = key.substring(0, key.length() - f[0].length());
                break;
            }
        }
        PaperCard card = ImageUtil.getPaperCardFromImageKey(base);
        if (card == null
                || card.getRules().isCustom()
                || IPaperCard.NO_COLLECTOR_NUMBER.equals(card.getCollectorNumber())) {
            return null;
        }
        CardEdition edition = StaticData.instance().getEditions().get(card.getEdition());
        if (edition == null || edition.getScryfallCode().isBlank()) {
            return null;
        }
        return ForgeConstants.URL_PIC_SCRYFALL_DOWNLOAD
                + ImageUtil.getScryfallDownloadUrl(
                        card, face, edition.getScryfallCode(), edition.getCardsLangCode(), false);
    }

    private static String token(String key) {
        String face = "";
        String rest = key;
        if (rest.endsWith(ImageKeys.BACKFACE_POSTFIX)) {
            face = "back";
            rest = rest.substring(0, rest.length() - ImageKeys.BACKFACE_POSTFIX.length());
        }
        // "t:<token name>|<set>[|<collector number>…]" – without a set there is nothing to look up
        // (this also covers Forge's placeholder keys such as t:hidden and t:morph).
        String[] parts = rest.substring(ImageKeys.TOKEN_PREFIX.length()).split("\\|");
        if (parts.length < 2) {
            return null;
        }
        CardEdition edition = StaticData.instance().getEditions().get(parts[1]);
        if (edition == null
                || edition.getType() == CardEdition.Type.CUSTOM_SET
                || edition.getTokensCode().isBlank()) {
            return null;
        }
        String number = null;
        if (parts.length > 2 && !parts[2].isBlank()) {
            number = parts[2];
        } else {
            // Like Forge: without a number, take the first printing of this token in the set.
            for (CardEdition.EditionEntry entry : edition.getTokens().get(parts[0])) {
                if (entry.collectorNumber() != null && !entry.collectorNumber().isEmpty()) {
                    number = entry.collectorNumber();
                    break;
                }
            }
        }
        if (number == null) {
            return null;
        }
        return ForgeConstants.URL_PIC_SCRYFALL_DOWNLOAD
                + ImageUtil.getScryfallTokenDownloadUrl(
                        number, edition.getTokensCode(), edition.getCardsLangCode(), face);
    }
}
