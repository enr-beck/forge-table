package forgetable.gateway.protocol;

import java.util.Map;

/**
 * One card as a player may see it. If hidden is true, only id, zone, ownerId, controllerId,
 * tapped and faceDown are filled; everything else is null/empty. Mirrors CardState in messages.ts.
 * imageKey: opaque id for GET /img/{imageKey} (phase 009); null when hidden, face down, unknown
 * to Scryfall or images are switched off.
 */
public record CardState(
        int id,
        boolean hidden,
        String zone,
        Integer ownerId,
        Integer controllerId,
        String name,
        String manaCost,
        String typeLine,
        String text,
        Integer power,
        Integer toughness,
        String loyalty,
        String setCode,
        String imageKey,
        boolean tapped,
        boolean faceDown,
        boolean sick,
        boolean token,
        int damage,
        Integer attachedToId,
        Map<String, Integer> counters) {
}
