package forgetable.gateway.forge;

import com.google.common.collect.Multiset;
import forge.card.MagicColor;
import forge.game.Game;
import forge.game.GameView;
import forge.game.card.CardView;
import forge.game.card.CounterEnumType;
import forge.game.card.CounterType;
import forge.game.combat.CombatView;
import forge.game.player.Player;
import forge.game.player.PlayerView;
import forge.game.spellability.StackItemView;
import forge.game.zone.ZoneType;
import forge.gamemodes.match.AbstractGuiGame;
import forge.gamemodes.match.Selection;
import forge.trackable.TrackableObject;
import forge.util.collect.FCollection;
import forgetable.gateway.images.ImageRegistry;
import forgetable.gateway.protocol.AttackerState;
import forgetable.gateway.protocol.CardState;
import forgetable.gateway.protocol.CombatState;
import forgetable.gateway.protocol.CommanderDamage;
import forgetable.gateway.protocol.CommanderState;
import forgetable.gateway.protocol.EntityRef;
import forgetable.gateway.protocol.GameState;
import forgetable.gateway.protocol.PlayerState;
import forgetable.gateway.protocol.ServerMessage;
import forgetable.gateway.protocol.StackItemState;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * Turns Forge's live view objects into protocol records for ONE player.
 *
 * Hidden information: what this player may know about a card is decided in {@link CardVisibility} only, by asking
 * Forge. The state never contains library cards; the ones Forge lets this player choose from go into the selection, and
 * only while it asks. How one card is sent: {@link CardStates}.
 */
public final class ViewProjector {

    private final AbstractGuiGame gui;
    /** Null = card images switched off (FT_IMAGES_ENABLED=false). */
    private final ImageRegistry images;

    /** Colours of this player's own deck. */
    private final String deckColors;

    private final AutoYields autoYields;
    private final PassUntil passUntil;

    private final CardVisibility visibility;
    private final CardStates cards;
    private final ChoiceOptions options;
    private final ViewFinder finder;

    public ViewProjector(AbstractGuiGame gui, ImageRegistry images, String deckColors) {
        this(gui, images, deckColors, false);
    }

    private ViewProjector(AbstractGuiGame gui, ImageRegistry images, String deckColors, boolean forSpectators) {
        this.gui = gui;
        this.images = images;
        this.deckColors = deckColors;
        this.visibility = new CardVisibility(gui, forSpectators);
        this.cards = new CardStates(gui, visibility, images);
        this.options = new ChoiceOptions(gui, visibility, cards);
        this.finder = new ViewFinder(gui, visibility);
        this.autoYields = new AutoYields(gui, this::text);
        this.passUntil = new PassUntil(gui);
    }

    /** A projector for spectators: youId null, no deck colours of their own, images of the cards they may see. */
    static ViewProjector forSpectators(AbstractGuiGame gui, ImageRegistry images) {
        return new ViewProjector(gui, images, "", true);
    }

    public AutoYields autoYields() {
        return autoYields;
    }

    public PassUntil passUntil() {
        return passUntil;
    }

    /** Card image ids; null = images switched off. */
    public ImageRegistry images() {
        return images;
    }

    /** The player this projector works for (null before the game is wired up). */
    public PlayerView you() {
        return gui.getCurrentPlayer();
    }

    /** What this player may know about cards; for the classes of this package that build messages. */
    CardVisibility visibility() {
        return visibility;
    }

    CardStates cardStates() {
        return cards;
    }

    ChoiceOptions options() {
        return options;
    }

    /** From an id the browser sent to Forge's object. */
    public ViewFinder finder() {
        return finder;
    }

    /** The id under which this player knows the card, see CardVisibility. */
    public int cardId(CardView c) {
        return visibility.cardId(c);
    }

    /** Whether an id this player sent means this card. */
    public boolean isCardId(int id, CardView c) {
        return visibility.isCardId(id, c);
    }

    /** The card's id for this player if they may see it, else null. */
    public Integer visibleCardId(CardView c) {
        return visibility.visibleCardId(c);
    }

    /** One of Forge's texts for this player, without the ids of cards they may not identify. */
    public String text(String forgeText) {
        return visibility.text(forgeText);
    }

    public GameState snapshot() {
        long start = visibility.ids().now();
        GameState state = currentState();
        visibility.ids().dropUnusedSince(start);
        return state;
    }

    private GameState currentState() {
        GameView game = gui.getGameView();
        PlayerView you = you();
        if (game == null) {
            return new GameState(
                    id(you), 0, null, null, List.of(), List.of(), null, List.of(), null, false, null, 0, false);
        }
        List<StackItemState> stack = new ArrayList<>();
        if (game.getStack() != null) {
            for (StackItemView item : game.getStack()) {
                stack.add(stackItem(item));
            }
        }
        // After the stack: a spell there already shows its colours (seenColors).
        List<PlayerState> players = new ArrayList<>();
        for (PlayerView p : game.getPlayers()) {
            players.add(player(p));
        }
        return new GameState(
                id(you),
                game.getTurn(),
                game.getPhase() == null ? null : game.getPhase().name(),
                id(game.getPlayerTurn()),
                players,
                stack,
                combat(game.getCombat()),
                autoYields.list(),
                passUntil.state(),
                game.isGameOver(),
                dayTime(gui.getDayTime()),
                game.getStormCount(),
                game.getPlayerTurn() != null && game.getPlayerTurn().getIsExtraTurn());
    }

    /**
     * Forge's day/night as the client names it (phase 054): "day", "night", or null before a card has made it day.
     * Forge tells the GUI with updateDayTime("Day"/"Night"), which AbstractGuiGame keeps; null at the start of a game.
     */
    static String dayTime(String forgeDayTime) {
        if ("Day".equals(forgeDayTime)) {
            return "day";
        }
        if ("Night".equals(forgeDayTime)) {
            return "night";
        }
        return null;
    }

    private PlayerState player(PlayerView p) {
        Map<String, Integer> mana = new LinkedHashMap<>();
        mana.put("W", p.getMana(MagicColor.WHITE));
        mana.put("U", p.getMana(MagicColor.BLUE));
        mana.put("B", p.getMana(MagicColor.BLACK));
        mana.put("R", p.getMana(MagicColor.RED));
        mana.put("G", p.getMana(MagicColor.GREEN));
        mana.put("C", p.getMana(MagicColor.COLORLESS));
        return new PlayerState(
                p.getId(),
                p.getName(),
                p.getLife(),
                p.getCounters(CounterEnumType.POISON),
                p.getZoneSize(ZoneType.Hand),
                p.getZoneSize(ZoneType.Library),
                visibleCards(p.getCards(ZoneType.Hand)),
                zone(p.getCards(ZoneType.Battlefield)),
                zone(p.getCards(ZoneType.Graveyard)),
                zone(p.getCards(ZoneType.Exile)),
                zone(p.getCards(ZoneType.Command)),
                mana,
                hasPriority(p),
                colors(p), // last: the zones above have just been noted in seenColors
                commanders(p),
                commanderDamage(p),
                playerCounters(p),
                // Phase 050: Forge keeps a player who lost in the view's player list and marks them; the game goes on
                // for the others when more than two play.
                p.getHasLost());
    }

    /**
     * The player's counters except poison, which has its own field (phase 054): energy, experience, rad, tickets, ...
     * Counters on players are public, like life; Forge's own player details list them all.
     */
    private static Map<String, Integer> playerCounters(PlayerView p) {
        Multiset<CounterType> all = p.getCounters();
        Map<String, Integer> out = new LinkedHashMap<>();
        if (all != null) {
            for (Multiset.Entry<CounterType> e : all.entrySet()) {
                if (!e.getElement().is(CounterEnumType.POISON) && e.getCount() > 0) {
                    out.put(e.getElement().getName(), e.getCount());
                }
            }
        }
        return out;
    }

    /**
     * The player's commanders and how often each was cast from the command zone (phase 039). Commanders are public
     * from the start of a game: Forge's own match screen shows every player's commanders with their casts
     * (PlayerView.getPlayerCommanderInfo), so no mayView here.
     */
    private static List<CommanderState> commanders(PlayerView p) {
        List<CommanderState> out = new ArrayList<>();
        List<CardView> commanders = p.getCommanders();
        if (commanders != null) {
            for (CardView c : commanders) {
                out.add(new CommanderState(c.getName(), p.getCommanderCast(c)));
            }
        }
        return out;
    }

    /** Combat damage this player has taken from each opponent's commander (phase 039); only commanders with some. */
    private static List<CommanderDamage> commanderDamage(PlayerView p) {
        List<CommanderDamage> out = new ArrayList<>();
        List<PlayerView> opponents = p.getOpponents();
        if (opponents == null) {
            return out;
        }
        for (PlayerView opponent : opponents) {
            List<CardView> commanders = opponent.getCommanders();
            if (commanders == null) {
                continue;
            }
            for (CardView c : commanders) {
                int damage = p.getCommanderDamage(c);
                if (damage > 0) {
                    out.add(new CommanderDamage(c.getName(), opponent.getId(), damage));
                }
            }
        }
        return out;
    }

    /**
     * Whether this player has priority: Forge's priority player. Not Forge's flag (PlayerView.getHasPriority): Forge
     * sets it only at the end of a round of priority, so before anybody passed in a game (a game started from a
     * state file, a stop in the first upkeep) nobody had it, and the client showed no buttons. While a spell or
     * ability resolves nobody has priority.
     */
    private boolean hasPriority(PlayerView p) {
        Game game = gui.getGameView().getGame();
        if (game == null) {
            return p.getHasPriority();
        }
        Player priority = game.getPhaseHandler().getPriorityPlayer();
        return priority != null
                && priority.getId() == p.getId()
                && !game.getStack().isResolving();
    }

    /** Own deck: all colours. Other players: only what their visible cards have shown so far. */
    private String colors(PlayerView p) {
        PlayerView you = you();
        if (you != null && you.getId() == p.getId()) {
            return deckColors;
        }
        return cards.seenColors(p);
    }

    /** All cards of a public zone; each one still goes through mayView. */
    private List<CardState> zone(Iterable<CardView> zone) {
        List<CardState> out = new ArrayList<>();
        if (zone != null) {
            for (CardView c : zone) {
                out.add(cards.card(c));
            }
        }
        return out;
    }

    /** Only the cards of a hidden zone (hand) that Forge lets this player see. */
    private List<CardState> visibleCards(Iterable<CardView> zone) {
        List<CardState> out = new ArrayList<>();
        if (zone != null) {
            for (CardView c : zone) {
                if (visibility.mayView(c)) {
                    out.add(cards.card(c));
                }
            }
        }
        return out;
    }

    private StackItemState stackItem(StackItemView item) {
        cards.noteColors(item.getSourceCard());
        return new StackItemState(
                item.getId(),
                text(item.getText()),
                item.getSourceCard() == null ? null : cardId(item.getSourceCard()),
                cards.imageKey(item.getSourceCard()),
                id(item.getActivatingPlayer()),
                stackTargets(item),
                autoYields.stateOf(item));
    }

    /** Targets as Forge's StackItemView reports them (cards, players, other stack items). */
    private List<EntityRef> stackTargets(StackItemView item) {
        List<EntityRef> out = new ArrayList<>();
        visibility.addRefs(out, item.getTargetCards());
        visibility.addRefs(out, item.getTargetPlayers());
        visibility.addRefs(out, item.getTargetStackItems());
        return out;
    }

    /**
     * Attackers, their defender and blockers from Forge's CombatView; null outside combat.
     * While blockers are being declared Forge lists them only as "planned". Those go to the player who declares
     * them (so a click is visible at once), not to the others: until it is confirmed, a block can be taken back.
     */
    private CombatState combat(CombatView combat) {
        if (combat == null || combat.getNumAttackers() == 0) {
            return null;
        }
        List<AttackerState> attackers = new ArrayList<>();
        for (CardView attacker : combat.getAttackers()) {
            if (!visibility.listed(attacker)) {
                continue;
            }
            List<Integer> blockers = new ArrayList<>();
            FCollection<CardView> confirmed = combat.getBlockers(attacker);
            FCollection<CardView> planned = combat.getPlannedBlockers(attacker); // includes the confirmed ones
            if (planned != null) {
                for (CardView b : planned) {
                    boolean visible = (confirmed != null && confirmed.contains(b)) || isYours(b);
                    if (visible && visibility.listed(b)) {
                        blockers.add(cardId(b));
                    }
                }
            }
            attackers.add(new AttackerState(cardId(attacker), visibility.ref(combat.getDefender(attacker)), blockers));
        }
        return new CombatState(attackers);
    }

    private boolean isYours(CardView card) {
        return card.getController() != null && card.getController().equals(you());
    }

    /**
     * Forge's setSelection for this player. Forge lists a card twice in {@code actionable} when the
     * Auto button would tap it; we send it once in actionableIds and once more in autoTapIds.
     * Cards to choose from that are not part of the state (library, sideboard) come with their details, if
     * Forge shows them to this player: it does so only for the time of the choice (tempShowCards).
     * dropTargets: the possible targets of the actionable hand cards, see DropTargetFinder.
     */
    public ServerMessage.Selection selection(Selection s) {
        return selection(s, List.of());
    }

    /**
     * As above, plus the cards Forge reveals to this player right now (showRevealedCards, e.g. an opponent's hand
     * card for Peek or a land an opponent searched for): they come in shownCards too, but not in cardIds, as they
     * are only there to be looked at. Only cards Forge lets this player see (it does so for the time of the reveal).
     */
    public ServerMessage.Selection selection(Selection s, List<CardView> revealed) {
        List<Integer> choosable = new ArrayList<>();
        Map<Integer, CardState> shown = new LinkedHashMap<>();
        for (CardView c : s.cards()) {
            if (visibility.listed(c)) {
                choosable.add(cardId(c));
            } else if (visibility.mayView(c)) {
                choosable.add(cardId(c));
                shown.put(cardId(c), cards.card(c));
            }
        }
        for (CardView c : revealed) {
            if (visibility.mayView(c) && !shown.containsKey(cardId(c))) {
                shown.put(cardId(c), cards.card(c));
            }
        }
        List<EntityRef> targets = new ArrayList<>();
        visibility.addRefs(targets, s.targets());
        List<EntityRef> chosen = new ArrayList<>();
        for (TrackableObject o : s.chosen()) {
            EntityRef r =
                    o instanceof CardView c && shown.containsKey(cardId(c)) ? visibility.cardRef(c) : visibility.ref(o);
            if (r != null && !chosen.contains(r)) {
                chosen.add(r);
            }
        }
        List<Integer> actionable = new ArrayList<>();
        List<Integer> autoTap = new ArrayList<>();
        for (Integer id : cardIds(s.actionable())) {
            if (!actionable.contains(id)) {
                actionable.add(id);
            } else if (!autoTap.contains(id)) {
                autoTap.add(id);
            }
        }
        return new ServerMessage.Selection(
                dedupe(choosable),
                s.min(),
                s.max(),
                targets,
                chosen,
                actionable,
                autoTap,
                List.copyOf(shown.values()),
                DropTargetFinder.find(gui.getGameController(), actionable, visibility::ref));
    }

    private List<Integer> cardIds(Iterable<CardView> views) {
        List<Integer> out = new ArrayList<>();
        if (views != null) {
            for (CardView c : views) {
                if (c != null && visibility.listed(c)) {
                    out.add(cardId(c));
                }
            }
        }
        return out;
    }

    private static List<Integer> dedupe(List<Integer> ids) {
        List<Integer> out = new ArrayList<>();
        for (Integer id : ids) {
            if (!out.contains(id)) {
                out.add(id);
            }
        }
        return out;
    }

    // ------------------------------------------------------------------ helpers

    static Integer id(PlayerView p) {
        return p == null ? null : p.getId();
    }
}
