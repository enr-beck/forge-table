package forgetable.gateway.forge;

import forge.game.phase.PhaseHandler;
import forge.game.phase.PhaseType;
import forge.game.spellability.SpellAbility;
import forge.game.spellability.SpellAbilityStackInstance;
import forge.gamemodes.match.input.Input;
import forge.gamemodes.match.input.InputAttack;
import forge.gamemodes.match.input.InputBlock;
import forge.gamemodes.match.input.InputConfirm;
import forge.gamemodes.match.input.InputConfirmMulligan;
import forge.gamemodes.match.input.InputLondonMulligan;
import forge.gamemodes.match.input.InputPassPriority;
import forge.gamemodes.match.input.PaymentInfo;
import forge.gamemodes.net.ProtocolGuiGame;
import forge.player.PlayerControllerHuman;
import forge.util.Localizer;

/**
 * Answers questions about what Forge asks this player right now: which kind of prompt it is, and whether there is
 * anything to do. "Input" is Forge's word for an open prompt.
 */
final class OpenPrompt {

    private final ProtocolGuiGame gui;
    private final PassUntil passUntil;
    /** The player's own stops after blockers are declared, in their own turns and in the others' (setPhaseStops). */
    private volatile boolean blockersStopOwn = true;

    private volatile boolean blockersStopOthers = true;

    OpenPrompt(ProtocolGuiGame gui, PassUntil passUntil) {
        this.gui = gui;
        this.passUntil = passUntil;
    }

    /** Forge's controller of this player, null before the game. */
    private PlayerControllerHuman controller() {
        return gui.getGameController() instanceof PlayerControllerHuman controller ? controller : null;
    }

    /** Forge's open prompt, null if there is none. */
    private Input input() {
        PlayerControllerHuman controller = controller();
        return controller == null ? null : controller.getInputQueue().getInput();
    }

    /** Whether Forge's current prompt is a question with two answers (InputConfirm: yes/no, or keep/mulligan). */
    boolean isQuestion() {
        Input input = input();
        return input instanceof InputConfirm || input instanceof InputConfirmMulligan;
    }

    /**
     * The step of the mulligan Forge's current prompt belongs to: "keep" (keep the opening hand?), "bottom" (choose
     * the cards for the bottom of the library, London mulligan), otherwise null.
     */
    String mulliganStep() {
        Input input = input();
        if (input instanceof InputConfirmMulligan) {
            return "keep";
        }
        return input instanceof InputLondonMulligan ? "bottom" : null;
    }

    /** Whether Forge's current prompt asks this player to declare attackers. */
    boolean isAttackDeclaration() {
        return input() instanceof InputAttack;
    }

    /** Whether Forge's current prompt asks this player to declare blockers. */
    boolean isBlockDeclaration() {
        return input() instanceof InputBlock;
    }

    /** Whether Forge's current prompt asks for the mana of something this player is casting. */
    boolean isOwnManaCost() {
        return PaymentInfo.isOwnManaCost(input());
    }

    /**
     * Whether Forge asks for priority with something on the stack although this player cannot do anything, or
     * after blockers are declared without a stop of the player's there (isUnchosenBlockersStop).
     * The answer is Forge's own (hasAvailableActions, from the same scan as the playable-card highlights, made
     * just before each priority prompt). Forge's matching setting YIELD_AUTO_PASS_NO_ACTIONS is not used: it
     * also passes with an empty stack and would skip the player's main phases.
     */
    boolean nothingToRespond() {
        PlayerControllerHuman controller = controller();
        if (controller == null || !hasPriorityWithoutActions(controller)) {
            return false;
        }
        return !controller.getGame().getStack().isEmpty() || isUnchosenBlockersStop(controller);
    }

    /**
     * Whether Forge stops after blockers are declared although the player set no stop there: the gateway always
     * keeps that stop for combat tricks (PlayerActions.setPhaseStops), so with nothing to do the client passes on.
     */
    private boolean isUnchosenBlockersStop(PlayerControllerHuman controller) {
        PhaseHandler phases = controller.getGame().getPhaseHandler();
        if (phases.getPhase() != PhaseType.COMBAT_DECLARE_BLOCKERS || passUntil.reached()) {
            return false;
        }
        return phases.isPlayerTurn(controller.getPlayer()) ? !blockersStopOwn : !blockersStopOthers;
    }

    /** The stops the player chose after blockers are declared (the gateway stops there in any case). */
    void setBlockersStops(boolean ownTurn, boolean otherTurns) {
        blockersStopOwn = ownTurn;
        blockersStopOthers = otherTurns;
    }

    /** Whether Forge asks for priority in this player's own main phase, stack empty, with nothing left to play. */
    boolean nothingToPlayInMain() {
        PlayerControllerHuman controller = controller();
        if (controller == null
                || !hasPriorityWithoutActions(controller)
                || !controller.getGame().getStack().isEmpty()) {
            return false;
        }
        PhaseHandler phases = controller.getGame().getPhaseHandler();
        return phases.isPlayerTurn(controller.getPlayer()) && phases.getPhase().isMain();
    }

    private static boolean hasPriorityWithoutActions(PlayerControllerHuman controller) {
        return controller.getInputQueue().getInput() instanceof InputPassPriority
                && !controller.getPlayer().getView().hasAvailableActions();
    }

    /** The trigger on top of the stack if this is Forge's "you may" question about it, otherwise null. */
    SpellAbility askingTrigger(String text) {
        PlayerControllerHuman controller = controller();
        if (controller == null || !text.startsWith(Localizer.getInstance().getMessage("lblUseTriggeredAbilityOf"))) {
            return null;
        }
        // Not peekAbility(): it crashes on an empty stack, as when a miracle card asks while it is drawn.
        SpellAbilityStackInstance item = controller.getGame().getStack().peek();
        SpellAbility top = item == null ? null : item.getSpellAbility();
        return top != null && top.isTrigger() && text.startsWith(triggerQuestion(top)) ? top : null;
    }

    /**
     * Forge's question about a "you may" trigger names only the card ("Use triggered ability of Elvish Pioneer?"),
     * because with detailed prompts on, its own dialog shows the text elsewhere. Adds the trigger's text from Forge
     * below the question, as Forge itself does with detailed prompts off. Forge asks while the trigger resolves, so
     * it is the top of the stack; the card's name in the question makes sure it is this one. Exception: miracle asks
     * before it uses the stack, and its question stays as Forge wrote it.
     */
    static String withTriggerText(String text, SpellAbility trigger) {
        String firstLine = triggerQuestion(trigger);
        String ability = AutoYields.triggerText(trigger);
        return ability.isBlank() ? text : firstLine + "\n" + ability + text.substring(firstLine.length());
    }

    private static String triggerQuestion(SpellAbility trigger) {
        return Localizer.getInstance().getMessage("lblUseTriggeredAbilityOf") + " "
                + trigger.getTrigger().getHostCard() + "?";
    }

    /**
     * Whether the text is Forge's plain priority prompt (InputBase.getTurnPhasePriorityMessage). Told from the text,
     * not from the open input: when Forge passes by itself, the input is already gone when its text arrives here.
     */
    static boolean isPriorityPrompt(String text) {
        return text.startsWith(Localizer.getInstance().getMessage("lblPriority") + ": ");
    }
}
