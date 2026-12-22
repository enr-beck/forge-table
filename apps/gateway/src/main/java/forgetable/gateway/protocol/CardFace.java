package forgetable.gateway.protocol;

import java.util.List;

/**
 * The other face of a card (phase 054): the back of a double-faced card (or its front while it is transformed),
 * or, for your own face-down card, the real card. Mirrors CardFace in messages.ts. Only sent when Forge lets
 * this player see it (IMayViewCards.mayFlip, CardView.canFaceDownBeShownTo). Also one half of a split or adventure
 * card (CardState.parts). frameColors: as CardState.frameColors, for this face.
 */
public record CardFace(
        String name,
        String manaCost,
        String typeLine,
        String text,
        Integer power,
        Integer toughness,
        String loyalty,
        String imageKey,
        List<KeywordState> keywords,
        String frameColors) {}
