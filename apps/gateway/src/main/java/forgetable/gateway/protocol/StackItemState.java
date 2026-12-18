package forgetable.gateway.protocol;

import java.util.List;

/** targets: cards, players and stack items this spell or ability targets. */
public record StackItemState(int id, String text, Integer sourceCardId, Integer controllerId, List<EntityRef> targets) {
}
