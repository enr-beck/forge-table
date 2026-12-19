package forgetable.gateway.forge;

import forge.ai.AiCache;
import forge.ai.PlayerControllerAi;
import forge.game.Game;
import forge.game.card.CardView;
import forge.game.phase.PhaseHandler;
import forge.game.player.Player;
import forge.game.spellability.SpellAbility;
import forge.game.undo.GameMemento;
import forge.gamemodes.match.input.InputPassPriority;
import forge.interfaces.IGameController;
import forge.player.PlayerControllerHuman;
import forge.util.AITimeoutTracker;
import forgetable.gateway.draft.SeededRandom;
import java.time.Duration;
import java.util.List;
import java.util.concurrent.ThreadLocalRandom;

/**
 * Asks Forge's AI what it would play in a human's place (phase 020). Only a question: nothing is played.
 * The caller makes sure that Forge's game thread is parked meanwhile (see InputGate).
 */
public final class AiTips {

    /** What the AI would do. card and ability are null for PASS and for NO_ANSWER (time limit reached). */
    public record Tip(Kind kind, CardView card, String ability) {}

    public enum Kind {
        LAND,
        SPELL,
        ABILITY,
        PASS,
        NO_ANSWER
    }

    private AiTips() {}

    /** Whether this player may ask now: Forge waits for them to play something, and a tip is available. */
    public static boolean mayAsk(IGameController controller) {
        return controller instanceof PlayerControllerHuman human
                && human.getInputQueue().getInput() instanceof InputPassPriority
                && available(human.getPlayer());
    }

    /** Tips exist for the player's own main phase with an empty stack. */
    static boolean available(Player player) {
        PhaseHandler phase = player.getGame().getPhaseHandler();
        return phase.isPlayerTurn(player)
                && phase.getPhase() != null
                && phase.getPhase().isMain()
                && player.getGame().getStack().isEmpty()
                && !player.isControlled();
    }

    /**
     * The AI's choice for this player, within about this time (if it is stuck, Forge stops it up to 2 seconds later).
     *
     * <p>While thinking, Forge's AI writes to the live game: who would activate an ability, its targets,
     * cached keywords, counters for ids. So the game is recorded before and put back afterwards, with the
     * same class Forge uses for undo (GameMemento records every field of every object of the game).
     */
    public static Tip ask(Player player, Duration limit) {
        GameMemento before = GameMemento.capture(player.getGame());
        try {
            return choose(player, limit, ThreadLocalRandom.current().nextLong());
        } finally {
            before.restore();
            if (!before.problems.isEmpty()) {
                System.err.println("Game not fully put back after a tip: " + before.problems);
            }
        }
    }

    /** The question itself, without putting the game back. */
    static Tip choose(Player player, Duration limit, long seed) {
        Game game = player.getGame();
        PlayerControllerAi ai = new PlayerControllerAi(game, player, player.getOriginalLobbyPlayer());
        // "Flat Monte Carlo" plays copies of the game to the end: slow, and not wanted for tips.
        ai.getAi().setFlatMonteCarloOverride(false);
        long session = AITimeoutTracker.key(game.getId(), player.getId());
        long start = System.nanoTime();
        // The AI opens its own session inside this one, and the outermost one sets the deadline.
        AITimeoutTracker.begin(session, limit.toNanos());
        // "Holder": a lambda may not assign to a local variable of the method around it, but to an array element.
        List<?>[] chosen = new List<?>[1];
        try {
            SeededRandom.unnoticed(seed, () -> {
                player.runWithController(() -> chosen[0] = ai.chooseSpellAbilityToPlay(), ai);
                return null;
            });
        } finally {
            AITimeoutTracker.end(session);
            AiCache.clear();
        }
        if (chosen[0] == null || chosen[0].isEmpty() || chosen[0].get(0) == null) {
            boolean expired = System.nanoTime() - start >= limit.toNanos();
            return new Tip(expired ? Kind.NO_ANSWER : Kind.PASS, null, null);
        }
        SpellAbility ability = (SpellAbility) chosen[0].get(0);
        Kind kind = ability.isLandAbility() ? Kind.LAND : ability.isSpell() ? Kind.SPELL : Kind.ABILITY;
        return new Tip(kind, ability.getHostCard().getView(), ability.toString());
    }
}
