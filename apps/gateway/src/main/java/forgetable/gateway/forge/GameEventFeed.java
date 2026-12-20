package forgetable.gateway.forge;

import forge.game.card.CardView;
import forge.game.event.GameEvent;
import forge.game.event.GameEventCardChangeZone;
import forge.game.event.GameEventPlayerDamaged;
import forge.game.event.GameEventSpellRemovedFromStack;
import forge.game.event.GameEventSpellResolved;
import forge.game.player.PlayerView;
import forge.game.spellability.SpellAbilityView;
import forge.game.zone.ZoneType;
import forgetable.gateway.protocol.GameEventEntry;
import forgetable.gateway.protocol.ServerMessage;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * Turns a batch of Forge's game events into the server message "gameEvents" for sounds (phase 048). Only what Forge's
 * events say, no rules of our own, and only the kind and the player, never a card (hidden information).
 * <ul>
 *   <li>draw: a card went from a library to a hand, as in Forge's own sounds (forge.sound.EventVisualizer)</li>
 *   <li>damage / combatDamage: a player was dealt damage ({@code GameEventPlayerDamaged.combat})</li>
 *   <li>countered: a spell or ability left the stack without resolving. Forge has no event of its own for it: when
 *       a stack item resolves, Forge sends GameEventSpellResolved (also when it fizzles, with hasFizzled) and then
 *       GameEventSpellRemovedFromStack; a countered item gets only the second one</li>
 * </ul>
 * One feed per player (Seat); Forge calls it on the game thread only.
 */
final class GameEventFeed {

    /** The stack item that resolved last (its SpellAbilityView id); Forge removes it from the stack right after. */
    private int lastResolved = -1;

    /** The message for this batch, or null if nothing in it makes a sound. */
    ServerMessage.GameEvents translate(List<GameEvent> events) {
        // Same kind and player once, with a count: seven cards drawn are one sound.
        Map<String, int[]> counts = new LinkedHashMap<>();
        for (GameEvent event : events) {
            if (event instanceof GameEventCardChangeZone e) {
                if (e.from() != null
                        && e.to() != null
                        && e.from().zoneType() == ZoneType.Library
                        && e.to().zoneType() == ZoneType.Hand) {
                    add(counts, "draw", e.to().player());
                }
            } else if (event instanceof GameEventPlayerDamaged e) {
                if (e.amount() > 0) {
                    add(counts, e.combat() ? "combatDamage" : "damage", e.target());
                }
            } else if (event instanceof GameEventSpellResolved e) {
                lastResolved = e.spell() == null ? -1 : e.spell().getId();
            } else if (event instanceof GameEventSpellRemovedFromStack e) {
                // sa is null when Forge empties the whole stack (end of a game).
                SpellAbilityView sa = e.sa();
                if (sa != null && sa.getId() != lastResolved) {
                    CardView host = sa.getHostCard();
                    add(counts, "countered", host == null ? null : host.getController());
                }
            }
        }
        if (counts.isEmpty()) {
            return null;
        }
        List<GameEventEntry> out = new ArrayList<>();
        for (Map.Entry<String, int[]> c : counts.entrySet()) {
            int[] v = c.getValue();
            out.add(new GameEventEntry(c.getKey().substring(0, c.getKey().indexOf(':')), v[0], v[1]));
        }
        return new ServerMessage.GameEvents(out);
    }

    /** counts: "kind:playerId" -> {playerId, count}. */
    private static void add(Map<String, int[]> counts, String kind, PlayerView player) {
        if (player == null) {
            return;
        }
        int id = player.getId();
        counts.computeIfAbsent(kind + ":" + id, k -> new int[] {id, 0})[1]++;
    }
}
