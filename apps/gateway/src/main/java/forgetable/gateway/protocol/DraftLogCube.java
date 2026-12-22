package forgetable.gateway.protocol;

import java.util.List;

/**
 * The cube of a pick log: its name and the dealt cards in the order they were dealt (pack by pack), as Forge's
 * "Name|SET|art number". So a replay does not depend on the saved list. Mirrors DraftLogCube in messages.ts.
 */
public record DraftLogCube(String name, List<String> cards) {}
