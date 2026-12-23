package forgetable.gateway.protocol;

/**
 * A theme random sets can be drawn from: Forge's tag (e.g. "CORE_SET"), its English label and how many sets it has.
 * Mirrors DraftTheme in messages.ts.
 */
public record DraftTheme(String id, String name, int sets) {}
