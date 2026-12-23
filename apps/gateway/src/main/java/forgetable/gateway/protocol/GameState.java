package forgetable.gateway.protocol;

import java.util.List;

public record GameState(
        Integer youId,
        int turn,
        String phase,
        Integer activePlayerId,
        List<PlayerState> players,
        List<StackItemState> stack,
        CombatState combat,
        List<AutoYieldState> autoYields,
        PassUntilState passUntil,
        boolean gameOver,
        String dayTime,
        int stormCount,
        boolean extraTurn) {}
