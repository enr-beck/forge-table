package forgetable.gateway.protocol;

import java.util.List;
import java.util.Map;

/**
 * One card as a player may see it. If hidden is true, only id, zone, ownerId, controllerId,
 * tapped and faceDown are filled; everything else is null/empty. Mirrors CardState in messages.ts.
 * id: Forge's id, or a substitute (a negative number) for a card this player may not identify, also a face-down one
 * they see lying there (phase 087, CardIds). It holds until the card moves or is turned; every other card id sent to
 * or by this player is the same number.
 * imageKey: opaque id for GET /img/{imageKey} (phase 009); null when hidden, face down, unknown
 * to Scryfall or images are switched off.
 * keywords: the current keywords of the shown face (phase 025); empty when hidden.
 * emblem: an emblem in the command zone (Forge's CardView.isEmblem, phase 046); false when hidden.
 * otherFace: the card's other face as this player may see it (phase 054), see CardFace; null otherwise.
 * currentText: Forge's text of the shown face as it is now, with abilities gained or lost during the game
 * (phase 056); null when hidden or when Forge has no text.
 * rarity: Forge's short rarity of the printing (L, C, U, R, M, S, T, ?; phase 060), as DraftCard.rarity; null when
 * hidden or face down, like setCode.
 * frameColors: the frame of the shown face as on a printed card of today (CardFrame): one of W U B R G, M (gold),
 * two or three of W U B R G for a hybrid card or a land making two colours, L for a land without coloured mana, C
 * otherwise; null when hidden.
 * layout: "split" or "adventure" when the printed card has two halves (as Forge's own card renderer tells them
 * apart), else null; also null when hidden or face down. parts: the halves as printed (split: left, right;
 * adventure: the card itself, then its adventure); empty otherwise.
 * exiledCardIds: the cards this card has exiled and that are still in exile (Forge's CardView.getExiledCards, as
 * its own card detail shows them, phase 068), e.g. the card under a Banisher Priest; empty when hidden.
 */
public record CardState(
        int id,
        boolean hidden,
        String zone,
        Integer ownerId,
        Integer controllerId,
        String name,
        String manaCost,
        String typeLine,
        String text,
        Integer power,
        Integer toughness,
        String loyalty,
        String setCode,
        String imageKey,
        boolean tapped,
        boolean faceDown,
        boolean sick,
        boolean token,
        int damage,
        Integer attachedToId,
        Map<String, Integer> counters,
        List<KeywordState> keywords,
        boolean emblem,
        CardFace otherFace,
        String currentText,
        String rarity,
        String frameColors,
        String layout,
        List<CardFace> parts,
        List<Integer> exiledCardIds) {

    /** A card this player may not see: only the public facts. */
    public static CardState hidden(
            int id, String zone, Integer ownerId, Integer controllerId, boolean tapped, boolean faceDown) {
        return new CardState(
                id,
                true,
                zone,
                ownerId,
                controllerId,
                null, // name
                null, // manaCost
                null, // typeLine
                null, // text
                null, // power
                null, // toughness
                null, // loyalty
                null, // setCode
                null, // imageKey
                tapped,
                faceDown,
                false, // sick
                false, // token
                0, // damage
                null, // attachedToId
                Map.of(), // counters
                List.of(), // keywords
                false, // emblem
                null, // otherFace
                null, // currentText
                null, // rarity
                null, // frameColors
                null, // layout
                List.of(), // parts
                List.of()); // exiledCardIds
    }
}
