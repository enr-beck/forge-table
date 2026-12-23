package forgetable.gateway.forge;

import forge.game.spellability.SpellAbility;
import forge.game.spellability.StackItemView;
import forge.gamemodes.match.AbstractGuiGame;
import forge.gamemodes.match.YieldUpdate;
import forge.interfaces.IGameController;
import forge.player.AutoYieldStore;
import forgetable.gateway.protocol.AutoYieldState;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.function.UnaryOperator;

/**
 * Auto-yield (phase 018): abilities of one card for which Forge passes priority by itself. Forge keeps them,
 * under a key with the card's real name, and forgets them when the game ends. The key stays in the gateway;
 * the browser gets a number and the text it has already seen on the stack.
 *
 * <p>Also the answers to "you may" triggers Forge gives by itself (phase 076). They hold for every card with the
 * same ability (owner's choice): Forge looks a key up with and without the card in front.
 */
public final class AutoYields {

    private final AbstractGuiGame gui;
    /** Forge's key; answer = whether it belongs to a "you may" question or to passing. Both may exist for one key. */
    private record Choice(String key, boolean answer) {}

    /** Forge's choice → what the browser sees, in the order they were chosen. */
    private final Map<Choice, AutoYieldState> known = new LinkedHashMap<>();

    private int nextId = 1;

    /** Forge's text as this player may read it (ViewProjector.text). */
    private final UnaryOperator<String> textForPlayer;

    AutoYields(AbstractGuiGame gui, UnaryOperator<String> textForPlayer) {
        this.gui = gui;
        this.textForPlayer = textForPlayer;
    }

    /** Whether Forge passes for this stack item; null = not possible (Forge offers it for abilities only). */
    Boolean stateOf(StackItemView item) {
        return possible(item) ? isSet(new Choice(item.getKey(), false)) : null;
    }

    /** The ones Forge still knows; those of a finished game are dropped here. */
    synchronized List<AutoYieldState> list() {
        known.keySet().removeIf(choice -> !isSet(choice));
        return new ArrayList<>(known.values());
    }

    /** Pass for this ability from now on. Returns false if Forge does not offer it for this item. */
    public boolean start(StackItemView item) {
        IGameController controller = gui.getGameController();
        if (!possible(item) || controller == null) {
            return false;
        }
        String key = item.getKey();
        String text = item.getText();
        // Not inside "synchronized": Forge passes priority in this call if the ability is on top of the stack.
        controller.sendYieldUpdate(new YieldUpdate.CardAutoYield(key, true));
        remember(new Choice(key, false), text, "pass");
        return true;
    }

    /**
     * Forge answers this trigger's "you may" question by itself from now on. The open question is not answered here.
     * trigger: the ability on top of the stack that asks.
     */
    public void answerAlways(SpellAbility trigger, boolean yes) {
        IGameController controller = gui.getGameController();
        if (controller == null) {
            return;
        }
        String key = AutoYieldStore.abilitySuffix(trigger.yieldKey());
        controller.sendYieldUpdate(new YieldUpdate.TriggerDecision(
                key, yes ? AutoYieldStore.TriggerDecision.ACCEPT : AutoYieldStore.TriggerDecision.DECLINE));
        String text = trigger.getTrigger().getHostCard().getName() + ": " + triggerText(trigger);
        remember(new Choice(key, true), text, yes ? "yes" : "no");
    }

    /** What the trigger says, as Forge writes it. */
    static String triggerText(SpellAbility trigger) {
        return trigger.getTrigger().replaceAbilityText(trigger.getTrigger().toString(), trigger);
    }

    private synchronized void remember(Choice choice, String text, String answer) {
        AutoYieldState old = known.get(choice);
        if (old == null || !old.answer().equals(answer)) {
            known.put(choice, new AutoYieldState(nextId++, textForPlayer.apply(text), answer));
        }
    }

    /** Ask again. An unknown id is fine: the game it belonged to may just have ended. */
    public void stop(int id) {
        Choice choice = choiceOf(id);
        IGameController controller = gui.getGameController();
        if (choice == null || controller == null) {
            return;
        }
        controller.sendYieldUpdate(
                choice.answer()
                        ? new YieldUpdate.TriggerDecision(choice.key(), AutoYieldStore.TriggerDecision.ASK)
                        : new YieldUpdate.CardAutoYield(choice.key(), false));
    }

    private synchronized Choice choiceOf(int id) {
        for (Map.Entry<Choice, AutoYieldState> e : known.entrySet()) {
            if (e.getValue().id() == id) {
                return e.getKey();
            }
        }
        return null;
    }

    private boolean isSet(Choice choice) {
        IGameController controller = gui.getGameController();
        if (controller == null) {
            return false;
        }
        return choice.answer()
                ? controller.getTriggerDecision(choice.key()) != AutoYieldStore.TriggerDecision.ASK
                : controller.shouldAutoYield(choice.key());
    }

    private static boolean possible(StackItemView item) {
        return item.isAbility() && item.getKey() != null && !item.getKey().isEmpty();
    }
}
