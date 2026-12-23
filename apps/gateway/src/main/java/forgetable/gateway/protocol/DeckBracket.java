package forgetable.gateway.protocol;

/**
 * The lowest Commander bracket (1 to 4) Forge finds fitting for a deck, and why (phase 075): Forge's own text, sections
 * separated by empty lines, the cards of a section indented. Mirrors DeckBracket in messages.ts.
 */
public record DeckBracket(int bracket, String explanation) {}
