package forgetable.gateway.protocol;

/** Forge passes for you until this phase (Forge's PhaseType name) of this player's turn (phase 076). */
public record PassUntilState(int playerId, String phase) {}
