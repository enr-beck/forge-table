package forgetable.gateway.protocol;

import java.util.List;

/**
 * The pack one seat saw at the start of a step: cards = indices into DraftReplay.cards in Forge's
 * order; picked = positions in cards that the seat took in this step (usually one, more when a card
 * lets the player pick again; none when the seat had no pack). Mirrors DraftReplaySeatPack in messages.ts.
 */
public record DraftReplaySeatPack(int seat, List<Integer> cards, List<Integer> picked) {}
