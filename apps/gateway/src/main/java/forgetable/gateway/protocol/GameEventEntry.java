package forgetable.gateway.protocol;

/**
 * One kind of game event in a batch of server message "gameEvents" (phase 048), for sounds. Mirrors GameEventEntry in
 * messages.ts. kind: "draw", "damage" (not in combat), "combatDamage" or "countered"; playerId: the player who drew,
 * was dealt the damage or whose spell was countered; count: how often it happened in this batch (at least 1).
 * Never a card: the client only needs to know that something happened, and to whom.
 */
public record GameEventEntry(String kind, int playerId, int count) {}
