package forgetable.gateway.forge;

import forge.game.spellability.StackItemView;
import forge.gamemodes.match.AbstractGuiGame;
import forge.gamemodes.match.YieldUpdate;
import forge.interfaces.IGameController;
import forgetable.gateway.protocol.AutoYieldState;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * Auto-yield (phase 018): abilities of one card for which Forge passes priority by itself. Forge keeps them,
 * under a key with the card's real name, and forgets them when the game ends. The key stays in the gateway;
 * the browser gets a number and the text it has already seen on the stack.
 */
public final class AutoYields {

    private final AbstractGuiGame gui;
    /** Forge's key → what the browser sees, in the order they were chosen. */
    private final Map<String, AutoYieldState> known = new LinkedHashMap<>();

    private int nextId = 1;

    AutoYields(AbstractGuiGame gui) {
        this.gui = gui;
    }

    /** Whether Forge passes for this stack item; null = not possible (Forge offers it for abilities only). */
    Boolean stateOf(StackItemView item) {
        return possible(item) ? isSet(item.getKey()) : null;
    }

    /** The ones Forge still knows; those of a finished game are dropped here. */
    synchronized List<AutoYieldState> list() {
        known.keySet().removeIf(key -> !isSet(key));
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
        synchronized (this) {
            if (!known.containsKey(key)) {
                known.put(key, new AutoYieldState(nextId++, text));
            }
        }
        return true;
    }

    /** Ask again. An unknown id is fine: the game it belonged to may just have ended. */
    public void stop(int id) {
        String key = keyOf(id);
        IGameController controller = gui.getGameController();
        if (key != null && controller != null) {
            controller.sendYieldUpdate(new YieldUpdate.CardAutoYield(key, false));
        }
    }

    private synchronized String keyOf(int id) {
        for (Map.Entry<String, AutoYieldState> e : known.entrySet()) {
            if (e.getValue().id() == id) {
                return e.getKey();
            }
        }
        return null;
    }

    private boolean isSet(String key) {
        IGameController controller = gui.getGameController();
        return controller != null && controller.shouldAutoYield(key);
    }

    private static boolean possible(StackItemView item) {
        return item.isAbility() && item.getKey() != null && !item.getKey().isEmpty();
    }
}
