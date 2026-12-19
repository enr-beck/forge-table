package forgetable.gateway.protocol;

/**
 * One keyword ability of a card as Forge names and explains it (phase 023). Mirrors KeywordState
 * in messages.ts. title: Forge's title with costs and amounts filled in ("Ward {2}"); reminder:
 * Forge's English reminder text, empty when Forge has none.
 */
public record KeywordState(String title, String reminder) {}
