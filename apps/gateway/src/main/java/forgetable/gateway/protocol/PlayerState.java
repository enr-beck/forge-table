package forgetable.gateway.protocol;

import java.util.List;
import java.util.Map;

public record PlayerState(
        int id,
        String name,
        int life,
        int poison,
        int handSize,
        int librarySize,
        List<CardState> hand,
        List<CardState> battlefield,
        List<CardState> graveyard,
        List<CardState> exile,
        List<CardState> command,
        Map<String, Integer> manaPool,
        boolean hasPriority,
        String colors,
        List<CommanderState> commanders,
        List<CommanderDamage> commanderDamage,
        Map<String, Integer> counters,
        boolean out) {}
