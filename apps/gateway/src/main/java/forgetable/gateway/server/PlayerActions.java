package forgetable.gateway.server;

import forge.card.MagicColor;
import forge.game.card.CardView;
import forge.game.phase.PhaseType;
import forge.game.player.PlayerView;
import forge.game.spellability.SpellAbility;
import forge.game.spellability.StackItemView;
import forge.game.zone.ZoneType;
import forge.gamemodes.match.DrawOfferMessage;
import forge.gamemodes.match.YieldUpdate;
import forge.gamemodes.match.input.Input;
import forge.gamemodes.match.input.InputAttack;
import forge.gamemodes.match.input.InputBlock;
import forge.gamemodes.match.input.InputConfirm;
import forge.gamemodes.match.input.PaymentInfo;
import forge.gamemodes.net.ProtocolGuiGame;
import forge.interfaces.IGameController;
import forge.player.PlayerControllerHuman;
import forgetable.gateway.forge.AiTips;
import forgetable.gateway.forge.JsonGuiRemote;
import forgetable.gateway.protocol.ClientAction;
import forgetable.gateway.protocol.ServerMessage;
import java.time.Duration;
import java.util.ArrayList;
import java.util.Collections;
import java.util.EnumSet;
import java.util.List;
import java.util.Set;

/**
 * What a player's action does: each one calls the method of Forge's controller that a click in Forge's own desktop
 * client would call. When it may run is decided by SeatActions, which calls this class on the seat's action thread
 * only. An action that names something Forge does not know is refused with a RoomException.
 */
final class PlayerActions {

    private final Room room;
    private final Seat seat;
    private final ProtocolGuiGame gui;
    private final JsonGuiRemote remote;
    /** Longest time for a tip (FT_TIP_TIMEOUT_MS). */
    private final Duration tipLimit;
    /** The prompt for which the others were told about a tip, so that asking again does not tell them twice. */
    private Input tippedPrompt;

    PlayerActions(Room room, Seat seat, ProtocolGuiGame gui, JsonGuiRemote remote, Duration tipLimit) {
        this.room = room;
        this.seat = seat;
        this.gui = gui;
        this.remote = remote;
        this.tipLimit = tipLimit;
    }

    /** Every action but concede and next game, which SeatActions does itself. */
    void perform(ClientAction action) throws InterruptedException {
        IGameController controller = gui.getGameController();
        if (controller == null) {
            throw new RoomException("no_game", "No game is running.");
        }
        perform(controller, action);
    }

    void perform(IGameController controller, ClientAction action) throws InterruptedException {
        if (action instanceof ClientAction.SelectCard a) {
            CardView card = remote.projector().finder().clickableCard(a.cardId());
            if (card == null) {
                throw new RoomException("unknown_card", "No card with id " + a.cardId());
            }
            controller.selectCard(card, null, null);
        } else if (action instanceof ClientAction.SelectCards a) {
            selectCards(controller, a.cardIds());
        } else if (action instanceof ClientAction.SelectPlayer a) {
            PlayerView player = remote.projector().finder().player(a.playerId());
            if (player == null) {
                throw new RoomException("unknown_player", "No player with id " + a.playerId());
            }
            controller.selectPlayer(player, null);
        } else if (action instanceof ClientAction.SelectStackItem a) {
            StackItemView item = remote.projector().finder().stackItem(a.stackId());
            if (item == null) {
                throw new RoomException("unknown_stack_item", "No stack item with id " + a.stackId());
            }
            controller.selectStackItem(item);
        } else if (action instanceof ClientAction.Ok) {
            Input prompt = openPrompt();
            if (PaymentInfo.autoForgotTheSacrifice(prompt)) {
                PaymentInfo.payWithAuto(prompt);
            } else {
                controller.selectButtonOk();
            }
        } else if (action instanceof ClientAction.Cancel) {
            controller.selectButtonCancel();
        } else if (action instanceof ClientAction.UseMana a) {
            Byte color = manaColor(a.color());
            if (color == null) {
                throw new RoomException("invalid_color", "Unknown mana color: " + a.color());
            }
            controller.useMana(color);
        } else if (action instanceof ClientAction.Undo) {
            controller.undoLastAction();
        } else if (action instanceof ClientAction.AskTip) {
            askTip();
        } else if (action instanceof ClientAction.SetPhaseStops a) {
            setPhaseStops(controller, a);
        } else if (action instanceof ClientAction.PassUntilEndOfTurn) {
            PlayerView you = remote.projector().you();
            if (you != null) {
                controller.sendYieldUpdate(new YieldUpdate.SetAutoPassUntilEndOfTurn(you, true));
                endCombatDeclaration(controller);
            }
        } else if (action instanceof ClientAction.PassUntil a) {
            passUntil(controller, a);
        } else if (action instanceof ClientAction.StopPassUntil) {
            remote.projector().passUntil().stop();
            remote.sendState();
        } else if (action instanceof ClientAction.AlwaysAnswer a) {
            alwaysAnswer(controller, a.yes());
        } else if (action instanceof ClientAction.PassUntilStackEmpty) {
            PlayerView you = remote.projector().you();
            // The last item may have resolved since the click: then there is nothing to pass for.
            if (you != null && gui.getGameView() != null && gui.getGameView().peekStack() != null) {
                // last argument: an opponent's spell or attack ends it (Forge's "Yield to stack")
                controller.sendYieldUpdate(new YieldUpdate.StackYield(you, true, true));
            }
        } else if (action instanceof ClientAction.StartAutoYield a) {
            StackItemView item = remote.projector().finder().stackItem(a.stackId());
            // null = it has just resolved, nothing to do; the state shows whether it worked
            if (item != null && remote.projector().autoYields().start(item)) {
                remote.sendState();
            }
        } else if (action instanceof ClientAction.StopAutoYield a) {
            remote.projector().autoYields().stop(a.id());
            remote.sendState();
        } else if (action instanceof ClientAction.OfferDraw) {
            controller.drawOfferAction(DrawOfferMessage.Action.OFFER);
        } else if (action instanceof ClientAction.AnswerDraw a) {
            controller.drawOfferAction(a.accept() ? DrawOfferMessage.Action.ACCEPT : DrawOfferMessage.Action.DECLINE);
        } else if (action instanceof ClientAction.ReorderHand a) {
            reorderHand(controller, a);
        } else {
            throw new IllegalStateException("No handler for " + action);
        }
    }

    /**
     * Forge answers only an open priority prompt by itself when it starts to pass. An open attack or block declaration
     * would keep waiting, so confirm it as it stands; Forge asks again if a creature must attack or block.
     */
    private void endCombatDeclaration(IGameController controller) {
        if (isCombatDeclaration(openPrompt())) {
            controller.selectButtonOk();
        }
    }

    /** The first card is the click, the others go along (Forge's desktop client does this for a pile of cards). */
    private void selectCards(IGameController controller, List<Integer> cardIds) {
        List<CardView> cards = new ArrayList<>();
        for (Integer id : cardIds == null ? List.<Integer>of() : cardIds) {
            CardView card = id == null ? null : remote.projector().finder().clickableCard(id);
            if (card == null) {
                throw new RoomException("unknown_card", "No card with id " + id);
            }
            cards.add(card);
        }
        if (cards.isEmpty()) {
            throw new RoomException("unknown_card", "No cards");
        }
        controller.selectCard(cards.get(0), cards.subList(1, cards.size()), null);
    }

    private void passUntil(IGameController controller, ClientAction.PassUntil a) {
        PlayerView player = remote.projector().finder().player(a.playerId());
        // singletonList, not List.of: the phase may be missing (null), and phases() then answers null
        Set<PhaseType> phase = phases(Collections.singletonList(a.phase()));
        if (player == null || phase == null) {
            throw new RoomException("invalid_phase", "Unknown player or phase: " + a);
        }
        if (!remote.projector().passUntil().start(player, phase.iterator().next())) {
            throw new RoomException("invalid_phase", "Forge does not stop there: " + a);
        }
        endCombatDeclaration(controller);
        remote.sendState();
    }

    /** The open "you may" question: remember the answer first, then give it. Ignored for any other prompt. */
    private void alwaysAnswer(IGameController controller, boolean yes) {
        SpellAbility trigger = remote.askingTrigger();
        if (trigger == null || !(openPrompt() instanceof InputConfirm)) {
            return;
        }
        remote.projector().autoYields().answerAlways(trigger, yes);
        remote.sendState();
        if (yes) {
            controller.selectButtonOk();
        } else {
            controller.selectButtonCancel();
        }
    }

    /** A tip for this player only; the others learn that there was one. */
    private void askTip() {
        PlayerControllerHuman human = runningGame();
        if (human == null || !AiTips.mayAsk(human)) {
            return;
        }
        boolean answered = remote.sendTip(human, tipLimit);
        Input prompt = openPrompt();
        if (answered && prompt != tippedPrompt) {
            tippedPrompt = prompt;
            room.tellOthers(seat, new ServerMessage.TipTaken(seat.name));
        }
    }

    /**
     * Phase stops → one Forge SkipPhase per phase and player: skip = the client wants no stop there.
     * "Own turn" are the turns of this seat's player, "opponent turn" those of every other player.
     * Forge itself decides what a skipped phase means (it still asks for attackers, blockers, targets).
     * Exception: Forge always stops after blockers are declared, so a combat trick fits there. Where the player
     * chose no stop, the client passes on at once if Forge finds nothing to cast or activate (JsonGuiRemote).
     */
    private void setPhaseStops(IGameController controller, ClientAction.SetPhaseStops stops) {
        Set<PhaseType> own = phases(stops.ownTurn());
        Set<PhaseType> opponent = phases(stops.opponentTurn());
        PlayerView you = remote.projector().you();
        if (own == null || opponent == null || you == null || gui.getGameView() == null) {
            throw new RoomException("invalid_phase", "Unknown phase or no game view: " + stops);
        }
        remote.setBlockersStops(
                own.contains(PhaseType.COMBAT_DECLARE_BLOCKERS), opponent.contains(PhaseType.COMBAT_DECLARE_BLOCKERS));
        for (PlayerView player : gui.getGameView().getPlayers()) {
            Set<PhaseType> stopsInTurn = player.equals(you) ? own : opponent;
            for (PhaseType phase : PhaseType.values()) {
                boolean skip = !stopsInTurn.contains(phase) && phase != PhaseType.COMBAT_DECLARE_BLOCKERS;
                if (!remote.projector().passUntil().keepsStop(player, phase, skip)) {
                    controller.sendYieldUpdate(new YieldUpdate.SkipPhase(player, phase, skip));
                }
            }
        }
    }

    /** Phase names → PhaseType values, or null if one is unknown. */
    private static Set<PhaseType> phases(List<String> names) {
        Set<PhaseType> result = EnumSet.noneOf(PhaseType.class);
        for (String name : names == null ? List.<String>of() : names) {
            try {
                result.add(PhaseType.valueOf(name));
            } catch (IllegalArgumentException | NullPointerException e) {
                return null;
            }
        }
        return result;
    }

    private static Byte manaColor(String c) {
        if (c == null) {
            return null;
        }
        return switch (c) {
            case "W" -> MagicColor.WHITE;
            case "U" -> MagicColor.BLUE;
            case "B" -> MagicColor.BLACK;
            case "R" -> MagicColor.RED;
            case "G" -> MagicColor.GREEN;
            case "C" -> MagicColor.COLORLESS;
            default -> null;
        };
    }

    /** Moves one of this player's hand cards; Forge only changes the order, then the new state goes out. */
    private void reorderHand(IGameController controller, ClientAction.ReorderHand move) {
        PlayerView you = remote.projector().you();
        List<CardView> hand = new ArrayList<>();
        if (you != null && you.getCards(ZoneType.Hand) != null) {
            you.getCards(ZoneType.Hand).forEach(hand::add);
        }
        CardView card = hand.stream()
                .filter(c -> remote.projector().isCardId(move.cardId(), c))
                .findFirst()
                .orElse(null);
        if (card == null) {
            throw new RoomException("unknown_card", "No hand card with id " + move.cardId());
        }
        if (move.index() < 0 || move.index() >= hand.size()) {
            throw new RoomException("invalid_index", "No hand position " + move.index());
        }
        controller.reorderHand(card, move.index());
        remote.sendState();
    }

    /**
     * Forge's current input for this player, or null if Forge is not asking them anything.
     * Forge creates a new Input object for every prompt, so the object identifies the prompt.
     */
    Input openPrompt() {
        PlayerControllerHuman controller = runningGame();
        return controller == null ? null : controller.getInputQueue().getInput();
    }

    /** Forge's controller of this human while a game is running, otherwise null. */
    PlayerControllerHuman runningGame() {
        if (gui != null
                && gui.getGameView() != null
                && !gui.getGameView().isGameOver()
                && gui.getGameController() instanceof PlayerControllerHuman controller) {
            return controller;
        }
        return null;
    }

    static boolean isCombatDeclaration(Input prompt) {
        return prompt instanceof InputAttack || prompt instanceof InputBlock;
    }
}
