package forgetable.gateway.protocol;

/**
 * One pick of the pick log. step = global pick number (1 = first pick of pack 1), index = position of
 * the card in the pack as the seat saw it, card = the card's name (for people reading the log).
 * auto = a human seat's pick made by Forge's AI (pick timer or seat handed to the AI).
 * Mirrors DraftPick in messages.ts.
 */
public record DraftPick(int step, int seat, int index, String card, boolean auto) {
}
