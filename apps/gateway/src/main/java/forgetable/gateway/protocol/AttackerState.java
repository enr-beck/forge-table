package forgetable.gateway.protocol;

import java.util.List;

/** One attacking creature from Forge's CombatView. defender is null if Forge reports none. */
public record AttackerState(int attackerId, EntityRef defender, List<Integer> blockerIds) {
}
