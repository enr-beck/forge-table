package forgetable.gateway.protocol;

import java.util.List;

/** Current combat; GameState.combat is null outside combat. */
public record CombatState(List<AttackerState> attackers) {
}
