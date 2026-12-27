package forgetable.gateway.forge;

import forge.game.GameFormat;
import forge.game.GameOutcome;
import forge.game.GameView;
import forge.game.card.CardView;
import forge.game.event.GameEvent;
import forge.game.event.GameEventFlipCoin;
import forge.game.event.GameEventFlipOntoBattlefield;
import forge.game.event.GameEventRollDie;
import forge.game.phase.PhaseHandler;
import forge.game.phase.PhaseType;
import forge.game.player.PlayerView;
import forge.game.player.RegisteredPlayer;
import forge.game.spellability.SpellAbility;
import forge.game.spellability.SpellAbilityStackInstance;
import forge.gamemodes.match.DrawOfferMessage;
import forge.gamemodes.match.Selection;
import forge.gamemodes.match.input.Input;
import forge.gamemodes.match.input.InputAttack;
import forge.gamemodes.match.input.InputBlock;
import forge.gamemodes.match.input.InputConfirm;
import forge.gamemodes.match.input.InputConfirmMulligan;
import forge.gamemodes.match.input.InputLondonMulligan;
import forge.gamemodes.match.input.InputPassPriority;
import forge.gamemodes.match.input.PaymentInfo;
import forge.gamemodes.net.IRemote;
import forge.gamemodes.net.ProtocolGuiGame;
import forge.gamemodes.net.event.GuiGameEvent;
import forge.gamemodes.net.event.IdentifiableNetEvent;
import forge.gamemodes.net.event.NetEvent;
import forge.player.PlayerControllerHuman;
import forge.util.Localizer;
import forge.util.ThreadUtil;
import forgetable.gateway.images.ImageRegistry;
import forgetable.gateway.protocol.CardState;
import forgetable.gateway.protocol.ReplyValue;
import forgetable.gateway.protocol.RequestPayload;
import forgetable.gateway.protocol.ServerMessage;
import java.time.Duration;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.TreeMap;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.TimeoutException;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.atomic.AtomicReference;

/**
 * Transport behind Forge's ProtocolGuiGame for one player. ProtocolGuiGame packs every IGuiGame
 * call into a GuiGameEvent (method + plain Java arguments, same process) and hands it to us:
 * <ul>
 *   <li>{@link #send}: one-way calls (state changed, prompt text, buttons, messages)</li>
 *   <li>{@link #sendAndWait}: questions; the calling game thread waits for the browser's reply</li>
 * </ul>
 */
public final class JsonGuiRemote implements IRemote {

    /** Where outgoing messages go (the player's seat, which forwards to its current connection). Must be thread-safe. */
    public interface Outbox {
        void send(ServerMessage message);

        /**
         * A gameOver has been sent. Called without holding {@link #order}: the seat then needs the room's lock, and
         * whoever has that lock may be waiting for the order (a reconnecting browser). ("default" = a method that an
         * implementation may leave out.)
         */
        default void gameOverSent() {}
    }

    /** ofClick: asked while a click is handled (ability menu), so it holds up the seat's action thread. */
    private record Pending(RequestMapper.Prepared prepared, CompletableFuture<Object> answer, boolean ofClick) {}

    private final Outbox out;
    /**
     * Held while a message is made and sent, so that messages leave in the order in which they were made. Without it, a
     * reconnecting browser's thread could look at the game, be overtaken by Forge's newer state, and send its older one
     * last. Only for the short work of making a message: never while waiting for a player, for Forge or for another
     * lock of the room.
     */
    private final Object order = new Object();

    private final Duration replyTimeout;
    private final AtomicInteger nextRequestId = new AtomicInteger(1);
    private final Map<Integer, Pending> pending = new ConcurrentHashMap<>();
    /** Questions that are over: answered, cancelled or timed out. */
    private final AtomicInteger finishedRequests = new AtomicInteger();

    /**
     * The game whose gameOver was sent last; each game of a match (phase 012) has its own GameView. One
     * reference instead of a flag plus "current game": Forge sends a game's last updates on another thread, and
     * such a late update could set the flag after the next game had reset it, so the next game's gameOver
     * was never sent (BestOfThreeTest, rarely). AtomicReference = a reference several threads may change safely.
     */
    private final AtomicReference<GameView> gameOverSentFor = new AtomicReference<>();

    /**
     * How many concedes (or leaves) of this player wait for the action thread. Above 0 no click may ask anything. An
     * AtomicInteger is a number that several threads may count up and down safely.
     */
    private final AtomicInteger givingUp = new AtomicInteger();

    private volatile boolean closed;
    /** For tests: runs just before a question is noted as open, the moment a closing seat used to miss. */
    volatile Runnable beforePending = () -> {};
    /** The room's gate (Seat sets it); the game thread counts as waiting while it waits for an answer here. */
    private volatile InputGate gate;
    /** The player's own stops after blockers are declared, in their own turns and in the others' (setPhaseStops). */
    private volatile boolean blockersStopOwn = true;

    private volatile boolean blockersStopOthers = true;

    private final ImageRegistry images;
    private ProtocolGuiGame gui;
    /** Forge's last setSelection, sent again with the revealed cards when they come and go. */
    private volatile Selection selection = Selection.NONE;
    /** The cards Forge reveals to this player right now (showRevealedCards), empty otherwise. */
    private volatile List<CardView> revealed = List.of();

    /** The trigger Forge's last prompt asks about ("you may"), null for any other prompt. */
    private volatile SpellAbility askingTrigger;

    private ViewProjector projector;
    private RequestMapper mapper;
    /** Forge's game log for this player (phase 036). */
    private GameLogFeed logFeed;
    /** Forge's game events for sounds (phase 049). */
    private final GameEventFeed eventFeed = new GameEventFeed();

    public JsonGuiRemote(Outbox out, Duration replyTimeout) {
        this(out, replyTimeout, null);
    }

    /** images: card image ids for the states (phase 009); null = images switched off. */
    public JsonGuiRemote(Outbox out, Duration replyTimeout, ImageRegistry images) {
        this.out = out;
        this.replyTimeout = replyTimeout;
        this.images = images;
    }

    /**
     * Must be called once, right after {@code new ProtocolGuiGame(remote)}.
     * deckColors: colours of this player's own deck (CardColors.ofDeck), sent to this player only.
     */
    public void attach(ProtocolGuiGame gui, String deckColors) {
        attach(gui, deckColors, null);
    }

    /** nameFormat: the narrowest format of this player's own deck (ChoiceFormat.narrowestFor), null = none. */
    public void attach(ProtocolGuiGame gui, String deckColors, GameFormat nameFormat) {
        this.gui = gui;
        this.projector = new ViewProjector(gui, images, deckColors);
        this.mapper = new RequestMapper(projector, nameFormat);
        this.logFeed = new GameLogFeed(projector::visibleCardId, projector::text);
    }

    /** The room's input gate: a question the game thread waits for lets a concede in (see InputGate). */
    public void useGate(InputGate gate) {
        this.gate = gate;
    }

    public ViewProjector projector() {
        return projector;
    }

    /** See the field: the seat holds this while it sends. */
    public Object order() {
        return order;
    }

    // ------------------------------------------------------------------ Forge -> browser

    @Override
    public void send(NetEvent event) {
        if (closed || !(event instanceof GuiGameEvent e)) {
            return;
        }
        Object[] a = e.getObjects();
        switch (e.getMethod()) {
            case setGameView, applyDelta, openView, showCombat, showManaPool, hideManaPool -> sendState();
            case showPromptMessage -> {
                // (PlayerView player, String message, CardView card)
                CardView card = (CardView) a[2];
                SpellAbility trigger = askingTrigger(text(a[1]));
                askingTrigger = trigger;
                String text = trigger == null ? text(a[1]) : withTriggerText(text(a[1]), trigger);
                boolean visible = card != null && gui.mayView(card);
                List<CardState> shown = visible ? projector.shownCards(List.of(card)) : List.of();
                out.send(new ServerMessage.Prompt(
                        projector.text(text),
                        visible ? projector.cardId(card) : null,
                        isPriorityPrompt(text),
                        shown.isEmpty() ? null : shown.get(0),
                        trigger != null));
            }
            case updateButtons ->
                // (PlayerView owner, String label1, String label2, boolean enable1, boolean enable2, boolean focus1)
                out.send(new ServerMessage.Buttons(
                        (String) a[1],
                        (String) a[2],
                        (Boolean) a[3],
                        (Boolean) a[4],
                        (Boolean) a[5],
                        isOwnManaCost(),
                        nothingToRespond(),
                        nothingToPlayInMain(),
                        isQuestion(),
                        mulliganStep(),
                        isAttackDeclaration(),
                        isBlockDeclaration(),
                        AiTips.mayAsk(gui.getGameController())));
            case setSelection -> {
                // (Selection selection) – what the current prompt accepts and marks
                selection = (Selection) a[0];
                out.send(projector.selection(selection, revealed));
            }
            case showRevealedCards -> {
                // (Iterable<CardView> cards) – Forge reveals these cards to this player until hideRevealedCards; its
                // own client shows them in its card displays. Here they travel with the selection (shownCards).
                List<CardView> cards = new ArrayList<>();
                ((Iterable<?>) a[0]).forEach(c -> cards.add((CardView) c));
                revealed = List.copyOf(cards);
                out.send(projector.selection(selection, revealed));
            }
            case hideRevealedCards -> {
                if (!revealed.isEmpty()) {
                    revealed = List.of();
                    out.send(projector.selection(selection, revealed));
                }
            }
            // Forge has ended a "pass until": at the target, or because an opponent did something.
            case applyYieldUpdate -> sendState();
            case message -> out.send(new ServerMessage.Notice("info", (String) a[1], projector.text(text(a[0]))));
            case showErrorDialog ->
                out.send(new ServerMessage.Notice("error", (String) a[1], projector.text(text(a[0]))));
            case flashIncorrectAction -> out.send(new ServerMessage.Notice("warning", null, ""));
            case updateDrawOffer -> out.send(drawOffer((DrawOfferMessage.Status) a[0]));
            case finishGame, afterGameEnd -> {
                sendGameOver();
                sendLog(gui.getGameView()); // Forge writes the outcome after the last state
            }
            default -> {
                // Display-only calls without meaning for the protocol yet (overlays, highlights, ...).
            }
        }
    }

    /**
     * Game thread: a batch of Forge's game events, as Forge hands it to the GUI (GameEventForwarder). Sends what
     * makes a sound (phase 049); the game state itself comes through Forge's own calls as before.
     */
    public void gameEvents(List<GameEvent> events) {
        if (closed) {
            return;
        }
        ServerMessage.GameEvents message = eventFeed.translate(events);
        if (message != null) {
            out.send(message);
        }
    }

    /**
     * Forge's draw offer (phase 048) as it is sent to every human of the game. Only players and their votes, nothing
     * about cards. Java note: `toLowerCase` turns Forge's enum names (PENDING, ACCEPTED, ...) into the protocol's words.
     */
    static ServerMessage.DrawOffer drawOffer(DrawOfferMessage.Status status) {
        List<ServerMessage.DrawVote> votes = status.entries().stream()
                .map(e -> new ServerMessage.DrawVote(
                        e.player().getId(), e.vote().name().toLowerCase(Locale.ROOT)))
                .toList();
        String result = status.result() == null ? null : status.result().name().toLowerCase(Locale.ROOT);
        return new ServerMessage.DrawOffer(status.offerer().getId(), votes, result);
    }

    /**
     * The public chance events among Forge's game events: coin flips (a card's flip, or the toss for who goes first),
     * dice rolls (phase 056; the dice of one batch in one message) and cards flipped onto the battlefield (phase 056,
     * Chaos Orb). All public, so nothing to filter beyond the names of face-down cards.
     */
    public void sendPublicEvents(List<GameEvent> events) {
        List<ServerMessage.DieRoll> dice = new ArrayList<>();
        for (GameEvent event : events) {
            if (closed) {
                return;
            }
            if (event instanceof GameEventFlipCoin flip && flip.flipper() != null) {
                out.send(new ServerMessage.CoinFlip(flip.flipper().getId(), flip.heads(), flip.startingToss()));
            } else if (event instanceof GameEventRollDie roll && roll.planar() == null) {
                // Planar dice belong to Planechase, which the gateway does not offer.
                dice.add(new ServerMessage.DieRoll(roll.sides(), roll.result()));
            } else if (event instanceof GameEventFlipOntoBattlefield flip && flip.finished()) {
                // Forge fires the event twice: at the start (for an animation) and once the result stands.
                List<String> hit = new ArrayList<>();
                for (CardView c : flip.hit()) {
                    hit.add(c.isFaceDown() ? null : c.getName());
                }
                out.send(new ServerMessage.FlipOntoBattlefield(
                        projector.cardId(flip.flipped()), flip.flipped().getName(), flip.timesFlipped(), hit));
            }
        }
        if (!dice.isEmpty()) {
            out.send(new ServerMessage.DiceRoll(dice));
        }
    }

    /**
     * Forge's AI is asked what it would play for this player, and the player gets the answer. Returns whether
     * there was one. The caller makes sure the game stands still meanwhile (InputGate).
     */
    public boolean sendTip(PlayerControllerHuman controller, Duration limit) {
        AiTips.Tip tip = AiTips.ask(controller.getPlayer(), limit);
        Integer cardId = projector.visibleCardId(tip.card());
        boolean answered = tip.kind() != AiTips.Kind.NO_ANSWER;
        if (tip.card() != null && cardId == null) {
            answered = false; // a card this player may not see: say nothing about it
        }
        String kind = !answered
                ? "none"
                : switch (tip.kind()) {
                    case LAND -> "land";
                    case SPELL -> "spell";
                    case ABILITY -> "ability";
                    default -> "pass";
                };
        out.send(
                cardId == null
                        ? new ServerMessage.Tip(kind, null, null, null)
                        : new ServerMessage.Tip(
                                kind, cardId, tip.card().getCurrentState().getName(), projector.text(tip.ability())));
        return answered;
    }

    /**
     * Forge's question about a "you may" trigger names only the card ("Use triggered ability of Elvish Pioneer?"),
     * because with detailed prompts on, its own dialog shows the text elsewhere. Adds the trigger's text from Forge
     * below the question, as Forge itself does with detailed prompts off. Forge asks while the trigger resolves, so
     * it is the top of the stack; the card's name in the question makes sure it is this one. Exception: miracle asks
     * before it uses the stack, and its question stays as Forge wrote it.
     */
    private static String withTriggerText(String text, SpellAbility trigger) {
        String firstLine = triggerQuestion(trigger);
        String ability = AutoYields.triggerText(trigger);
        return ability.isBlank() ? text : firstLine + "\n" + ability + text.substring(firstLine.length());
    }

    /** The trigger on top of the stack if this is Forge's "you may" question about it, otherwise null. */
    private SpellAbility askingTrigger(String text) {
        if (!text.startsWith(Localizer.getInstance().getMessage("lblUseTriggeredAbilityOf"))
                || !(gui.getGameController() instanceof PlayerControllerHuman controller)) {
            return null;
        }
        // Not peekAbility(): it crashes on an empty stack, as when a miracle card asks while it is drawn.
        SpellAbilityStackInstance item = controller.getGame().getStack().peek();
        SpellAbility top = item == null ? null : item.getSpellAbility();
        return top != null && top.isTrigger() && text.startsWith(triggerQuestion(top)) ? top : null;
    }

    private static String triggerQuestion(SpellAbility trigger) {
        return Localizer.getInstance().getMessage("lblUseTriggeredAbilityOf") + " "
                + trigger.getTrigger().getHostCard() + "?";
    }

    /** The trigger the open prompt asks about with "you may" (see askingTrigger), otherwise null. */
    public SpellAbility askingTrigger() {
        return askingTrigger;
    }

    /** Whether Forge's current prompt is a question with two answers (InputConfirm: yes/no, or keep/mulligan). */
    private boolean isQuestion() {
        if (!(gui.getGameController() instanceof PlayerControllerHuman controller)) {
            return false;
        }
        Input input = controller.getInputQueue().getInput();
        return input instanceof InputConfirm || input instanceof InputConfirmMulligan;
    }

    /**
     * The step of the mulligan Forge's current prompt belongs to: "keep" (keep the opening hand?), "bottom" (choose
     * the cards for the bottom of the library, London mulligan), otherwise null.
     */
    private String mulliganStep() {
        if (!(gui.getGameController() instanceof PlayerControllerHuman controller)) {
            return null;
        }
        Input input = controller.getInputQueue().getInput();
        if (input instanceof InputConfirmMulligan) {
            return "keep";
        }
        return input instanceof InputLondonMulligan ? "bottom" : null;
    }

    /** Whether Forge's current prompt asks this player to declare attackers. */
    private boolean isAttackDeclaration() {
        return gui.getGameController() instanceof PlayerControllerHuman controller
                && controller.getInputQueue().getInput() instanceof InputAttack;
    }

    /** Whether Forge's current prompt asks this player to declare blockers. */
    private boolean isBlockDeclaration() {
        return gui.getGameController() instanceof PlayerControllerHuman controller
                && controller.getInputQueue().getInput() instanceof InputBlock;
    }

    /**
     * Whether the text is Forge's plain priority prompt (InputBase.getTurnPhasePriorityMessage). Told from the text,
     * not from the open input: when Forge passes by itself, the input is already gone when its text arrives here.
     */
    private static boolean isPriorityPrompt(String text) {
        return text.startsWith(Localizer.getInstance().getMessage("lblPriority") + ": ");
    }

    /** Whether Forge's current prompt asks for the mana of something this player is casting. */
    private boolean isOwnManaCost() {
        return gui.getGameController() instanceof PlayerControllerHuman controller
                && PaymentInfo.isOwnManaCost(controller.getInputQueue().getInput());
    }

    /**
     * Whether Forge asks for priority with something on the stack although this player cannot do anything, or
     * after blockers are declared without a stop of the player's there (isUnchosenBlockersStop).
     * The answer is Forge's own (hasAvailableActions, from the same scan as the playable-card highlights, made
     * just before each priority prompt). Forge's matching setting YIELD_AUTO_PASS_NO_ACTIONS is not used: it
     * also passes with an empty stack and would skip the player's main phases.
     */
    private boolean nothingToRespond() {
        if (!(gui.getGameController() instanceof PlayerControllerHuman controller)
                || !hasPriorityWithoutActions(controller)) {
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
        if (phases.getPhase() != PhaseType.COMBAT_DECLARE_BLOCKERS
                || projector.passUntil().reached()) {
            return false;
        }
        return phases.isPlayerTurn(controller.getPlayer()) ? !blockersStopOwn : !blockersStopOthers;
    }

    /** The stops the player chose after blockers are declared (the gateway stops there in any case). */
    public void setBlockersStops(boolean ownTurn, boolean otherTurns) {
        blockersStopOwn = ownTurn;
        blockersStopOthers = otherTurns;
    }

    /** Whether Forge asks for priority in this player's own main phase, stack empty, with nothing left to play. */
    private boolean nothingToPlayInMain() {
        if (!(gui.getGameController() instanceof PlayerControllerHuman controller)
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

    @Override
    public Object sendAndWait(IdentifiableNetEvent event) {
        if (!(event instanceof GuiGameEvent e)) {
            return null;
        }
        RequestMapper.Prepared prepared = mapper.prepare(e.getMethod(), e.getObjects());
        if (prepared == null) {
            return RequestMapper.immediateAnswer(e.getMethod(), e.getObjects());
        }
        if (isOutWhileOthersPlay()) {
            return prepared.fallback();
        }
        int id = nextRequestId.getAndIncrement();
        // A question asked inside a click comes on the seat's action thread; only the game thread parks here.
        boolean ofClick = !ThreadUtil.isGameThread();
        Pending p = new Pending(prepared, new CompletableFuture<>(), ofClick);
        beforePending.run();
        pending.put(id, p);
        // Looked at after pending.put, while close() and startGivingUp do it the other way round (first their mark,
        // then the open questions): whichever comes first, one of the two notices the other.
        if (closed) {
            pending.remove(id);
            finishedRequests.incrementAndGet();
            return prepared.fallback();
        }
        if (ofClick && givingUp.get() > 0) {
            pending.remove(id);
            finishedRequests.incrementAndGet();
            return declined(prepared);
        }
        sendState(); // the question may refer to cards that just changed
        synchronized (order) {
            // A browser that reconnected in the meantime has got the question already and may even have answered it.
            if (!p.answer().isDone()) {
                out.send(new ServerMessage.Request(id, prepared.payload()));
            }
        }
        InputGate parkedIn = ofClick ? null : gate;
        if (parkedIn != null) {
            parkedIn.questionAsked();
        }
        try {
            return p.answer().get(replyTimeout.toSeconds(), TimeUnit.SECONDS);
        } catch (TimeoutException ex) {
            if (!p.answer().complete(prepared.fallback())) {
                return p.answer().join(); // answered at the last moment
            }
            out.send(new ServerMessage.RequestCancelled(id));
            return prepared.fallback();
        } catch (InterruptedException ex) {
            Thread.currentThread().interrupt();
            return prepared.fallback();
        } catch (ExecutionException ex) {
            return prepared.fallback();
        } finally {
            pending.remove(id);
            finishedRequests.incrementAndGet();
            if (parkedIn != null) {
                parkedIn.questionAnswered();
            }
        }
    }

    /**
     * Whether this player has lost while the others play on (three or four players). Forge still asks them: when a
     * player loses, it reveals that player's face-down cards to everybody who ever sat at the table and waits until each
     * has closed the dialog. A player who is out may have left long ago, and the game would stand still until
     * FT_REPLY_TIMEOUT_SECONDS. With two players the game is over by then, and the loser may take their time.
     */
    private boolean isOutWhileOthersPlay() {
        GameView game = gui == null ? null : gui.getGameView();
        PlayerView you = game == null ? null : projector.you();
        return you != null
                && you.getHasLost()
                && !game.isGameOver()
                && game.getPlayers() != null
                && game.getPlayers().size() > 2;
    }

    /** How many questions are over; if it grew since a click arrived, the click was made before or beside one of them. */
    public int finishedRequests() {
        return finishedRequests.get();
    }

    // ------------------------------------------------------------------ browser -> Forge

    /**
     * Delivers the browser's answer. Throws IllegalArgumentException (request stays open)
     * if the request is unknown or the reply does not fit it.
     */
    public void onReply(int requestId, ReplyValue value) {
        Pending p = pending.get(requestId);
        if (p == null) {
            throw new IllegalArgumentException("No open request with id " + requestId);
        }
        Object answer = p.prepared().convert().apply(value);
        p.answer().complete(answer);
    }

    /**
     * Game ended by a concede: answer every open question with its fallback so the game thread
     * can finish, and tell the browser the dialogs are gone. The remote keeps working.
     */
    public void cancelOpenRequests() {
        for (Map.Entry<Integer, Pending> e : pending.entrySet()) {
            if (e.getValue().answer().complete(e.getValue().prepared().fallback())) {
                out.send(new ServerMessage.RequestCancelled(e.getKey()));
            }
        }
    }

    /**
     * The player concedes or leaves: a question a click has opened is closed at once, and until
     * {@link #givingUpRuns} no click opens another, because the concede waits in line behind the click. Questions
     * of the game thread stay open here: they do not hold up the concede (InputGate), and answering one now would let
     * the game go on, for example resolve a spell, before the player is out. The seat closes them after the concede.
     */
    public void startGivingUp() {
        givingUp.incrementAndGet();
        for (Map.Entry<Integer, Pending> e : pending.entrySet()) {
            Pending p = e.getValue();
            if (p.ofClick() && p.answer().complete(declined(p.prepared()))) {
                out.send(new ServerMessage.RequestCancelled(e.getKey()));
            }
        }
    }

    /** Action thread: the concede has its turn, every click before it is over. */
    public void givingUpRuns() {
        givingUp.decrementAndGet();
    }

    /** Whether a concede of this player waits for the clicks before it. */
    public boolean isGivingUp() {
        return givingUp.get() > 0;
    }

    /**
     * The answer to a click's question that does nothing: no to a yes/no question ("Use Serum Powder's ability?", whose
     * fallback is yes), otherwise the fallback, which is "nothing chosen" for the menus a click opens.
     */
    private static Object declined(RequestMapper.Prepared prepared) {
        return prepared.payload() instanceof RequestPayload.Confirm ? Boolean.FALSE : prepared.fallback();
    }

    /**
     * After a reconnect: sends the current state, gameOver if the game has ended, and every
     * question that is still open (same requestId, so a late answer still fits). The caller holds {@link #order} and,
     * before it, the room's lock.
     */
    public void resync() {
        GameView game = gui == null ? null : gui.getGameView();
        // Forge (2.0.16) pushes the game view once before HostedMatch assigns this GUI its player.
        // Without a player there is no seat to filter for, so wait for the next push.
        if (closed || game == null || projector.you() == null) {
            return;
        }
        out.send(new ServerMessage.State(projector.snapshot()));
        ServerMessage.GameLogMessage log = logFeed.all();
        if (log != null) {
            out.send(log);
        }
        sendLog(game);
        if (game.isGameOver()) {
            gameOverSentFor.set(game);
            out.send(gameOver(game));
            out.gameOverSent();
        }
        for (Map.Entry<Integer, Pending> e : new TreeMap<>(pending).entrySet()) {
            // Answered or cancelled a moment ago: its requestCancelled is out or on its way, and must stay the last
            // word.
            if (!e.getValue().answer().isDone()) {
                out.send(new ServerMessage.Request(
                        e.getKey(), e.getValue().prepared().payload()));
            }
        }
    }

    /** Room removed: answer every open question with its fallback and stop sending. */
    public void close() {
        closed = true;
        for (Pending p : pending.values()) {
            p.answer().complete(p.prepared().fallback());
        }
    }

    // ------------------------------------------------------------------ helpers

    /** Sends a fresh snapshot; the first time the game is over, also sends gameOver. */
    public void sendState() {
        GameView game = gui == null ? null : gui.getGameView();
        // Forge (2.0.16) pushes the game view once before HostedMatch assigns this GUI its player.
        // Without a player there is no seat to filter for, so wait for the next push.
        if (closed || game == null || projector.you() == null) {
            return;
        }
        boolean over;
        synchronized (order) {
            out.send(new ServerMessage.State(projector.snapshot()));
            sendLog(game);
            // getAndSet: of two threads only the first one sees another game here and sends.
            over = game.isGameOver() && gameOverSentFor.getAndSet(game) != game;
            if (over) {
                out.send(gameOver(game));
            }
        }
        if (over) {
            out.gameOverSent();
        }
    }

    /**
     * Sends the entries Forge added to the game log since the last time, filtered for this player.
     */
    private void sendLog(GameView game) {
        if (closed || game == null || logFeed == null || projector.you() == null) {
            return;
        }
        synchronized (order) {
            ServerMessage.GameLogMessage log = logFeed.update(game.getGameLog());
            if (log != null) {
                out.send(log);
            }
        }
    }

    /** gameOver with the match score when the match has several games (Forge's Match, same process). */
    private static ServerMessage.GameOver gameOver(GameView game) {
        return new ServerMessage.GameOver(winner(game), MatchScores.info(game.getMatch()));
    }

    /**
     * The winner's name from Forge's outcome of this game, null for a draw. Not GameView.getWinningPlayerName:
     * Forge sets the view's game-over flag before the winner's name, so another thread sending in between
     * would report a game without a winner (RoomGameTest, rarely). The outcome is complete before that flag.
     * The name is the in-game player's, fixed when the game began, not the lobby player's (which can change):
     * puzzle rooms share Forge's single GUI lobby player and rename it whenever another puzzle starts.
     */
    static String winner(GameView game) {
        GameOutcome outcome = game.getMatch() == null ? null : game.getMatch().getOutcomeById(game.getId());
        if (outcome == null) {
            return game.getWinningPlayerName();
        }
        RegisteredPlayer winner = outcome.getWinningPlayer();
        return winner == null ? null : outcome.getPlayerNames().get(winner);
    }

    private void sendGameOver() {
        GameView game = gui == null ? null : gui.getGameView();
        if (game != null && game.isGameOver() && gameOverSentFor.get() != game) {
            sendState();
        }
    }

    private static String text(Object o) {
        return o == null ? "" : o.toString();
    }
}
