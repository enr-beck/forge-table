package forgetable.gateway.protocol;

/**
 * One card in a pack or pool, as Forge describes the printing. power/toughness/loyalty are Forge's
 * printed values (may be "*"), null if the card has none. rarity = Forge's short rarity (C, U, R, M, ...),
 * colors = the card's colours as WUBRG letters ("" = colourless). rating = Forge's pick score in the card's
 * set (CardRanker.getRawScore, 0-100, higher = picked earlier), rounded; null for basic lands and unranked
 * cards. frameColors: the frame as CardState.frameColors (CardFrame), for the art-only card face.
 * manaValue = Forge's mana value, 0 without a mana cost. Mirrors DraftCard in messages.ts.
 */
public record DraftCard(
        String name,
        String manaCost,
        String typeLine,
        String text,
        String power,
        String toughness,
        String loyalty,
        String rarity,
        String colors,
        String setCode,
        String imageKey,
        Integer rating,
        String frameColors,
        int manaValue) {}
