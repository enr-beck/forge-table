package forgetable.gateway.protocol;

import java.util.List;

/**
 * The possible targets of one hand card's spells (phase 047), from Forge; empty = the spells have no targets.
 * Mirrors DropTargets in messages.ts.
 */
public record DropTargets(int cardId, List<EntityRef> targets) {}
