package forgetable.gateway.protocol;

import java.util.List;

/**
 * targets: cards, players and stack items this spell or ability targets.
 * imageKey: image of the source card, same rules as CardState.imageKey.
 * autoYield: whether Forge passes for this ability by itself; null = not possible (phase 018).
 */
public record StackItemState(
        int id,
        String text,
        Integer sourceCardId,
        String imageKey,
        Integer controllerId,
        List<EntityRef> targets,
        Boolean autoYield) {}
