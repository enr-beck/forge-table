package forgetable.gateway.protocol;

/**
 * One line of Forge's game log as one player may see it (phase 036). Mirrors LogEntry in messages.ts.
 * kind: Forge's entry type in camel case ("stackAdd", "combat", "damage", ...); text: Forge's English line as
 * it is; cardId: the card the line is about, only if this player may see it, else null.
 */
public record LogEntry(String kind, String text, Integer cardId) {}
