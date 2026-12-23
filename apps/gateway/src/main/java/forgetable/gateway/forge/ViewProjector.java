package forgetable.gateway.forge;

import com.google.common.collect.Multiset;
import forge.card.CardStateName;
import forge.card.ColorSet;
import forge.card.MagicColor;
import forge.game.Game;
import forge.game.GameEntityView;
import forge.game.GameView;
import forge.game.card.CardView;
import forge.game.card.CardView.CardStateView;
import forge.game.card.CounterEnumType;
import forge.game.card.CounterType;
import forge.game.combat.CombatView;
import forge.game.keyword.Keyword;
import forge.game.keyword.KeywordCollectionView;
import forge.game.keyword.KeywordView;
import forge.game.player.Player;
import forge.game.player.PlayerView;
import forge.game.spellability.SpellAbilityView;
import forge.game.spellability.StackItemView;
import forge.game.zone.ZoneType;
import forge.gamemodes.match.AbstractGuiGame;
import forge.gamemodes.match.Selection;
import forge.player.AbilityChoice;
import forge.trackable.TrackableObject;
import forge.util.collect.FCollection;
import forgetable.gateway.images.ImageRegistry;
import forgetable.gateway.protocol.AttackerState;
import forgetable.gateway.protocol.CardFace;
import forgetable.gateway.protocol.CardState;
import forgetable.gateway.protocol.ChoiceOption;
import forgetable.gateway.protocol.CombatState;
import forgetable.gateway.protocol.CommanderDamage;
import forgetable.gateway.protocol.CommanderState;
import forgetable.gateway.protocol.EntityRef;
import forgetable.gateway.protocol.GameState;
import forgetable.gateway.protocol.KeywordState;
import forgetable.gateway.protocol.PlayerState;
import forgetable.gateway.protocol.ServerMessage;
import forgetable.gateway.protocol.StackItemState;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Turns Forge's live view objects into protocol records for ONE player.
 *
 * Hidden information: whether a card's details may be sent is decided only by Forge
 * ({@code gui.mayView(card)}). The state never contains library cards; the ones Forge lets this player
 * choose from go into the selection, and only while it asks. We never send a card's alternate
 * (e.g. real face of a face-down) state, and for hidden cards only public facts. The same goes for
 * image ids (phase 009): only for cards this player may see, never for face-down cards. And for the card's own id
 * (phase 087): every id that leaves or enters here goes through {@link CardIds}, which hides Forge's id of a card this
 * player may not identify.
 */
public final class ViewProjector {

    private final AbstractGuiGame gui;
    /** Null = card images switched off (FT_IMAGES_ENABLED=false): every imageKey is null. */
    private final ImageRegistry images;

    /** Colours of this player's own deck. */
    private final String deckColors;
    /**
     * Player id -> colours (Forge's bit mask) of that player's cards this player has seen during the game.
     * The other players' deck colours are hidden information, so only these are sent.
     * ConcurrentHashMap: snapshots are made on Forge's threads and, after a reconnect, on the connection's.
     */
    private final Map<Integer, Integer> seenColors = new ConcurrentHashMap<>();

    private final AutoYields autoYields;
    private final PassUntil passUntil;

    /** For spectators (phase 051): no player of their own, so the gui's mayView alone decides (SpectatorFeed). */
    private final boolean forSpectators;

    private final CardIds ids;

    public ViewProjector(AbstractGuiGame gui, ImageRegistry images, String deckColors) {
        this(gui, images, deckColors, false);
    }

    private ViewProjector(AbstractGuiGame gui, ImageRegistry images, String deckColors, boolean forSpectators) {
        this.gui = gui;
        this.images = images;
        this.deckColors = deckColors;
        this.autoYields = new AutoYields(gui, this::text);
        this.passUntil = new PassUntil(gui);
        this.forSpectators = forSpectators;
        this.ids = new CardIds(() -> gui == null ? null : gui.getGameView(), this::mayIdentify);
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

    /**
     * Whether this viewer may know which card this is. Forge's mayView alone does not say so: it also lets everybody see
     * a face-down creature, as the nameless 2/2 it is. Spectators never look below a face-down card, as in
     * SpectatorFeed.
     */
    private boolean mayIdentify(CardView c) {
        return gui.mayView(c) && (!c.isFaceDown() || maySeeFace(c));
    }

    /** Whether this player may look at the real face of a face-down card (Forge's canFaceDownBeShownTo). */
    private boolean maySeeFace(CardView faceDown) {
        PlayerView you = you();
        return !forSpectators && you != null && faceDown.canFaceDownBeShownTo(you);
    }

    /** The id under which this player knows the card: Forge's, or a substitute if they may not identify it. */
    public int cardId(CardView c) {
        return ids.idOf(c);
    }

    /** Whether an id this player sent means this card. */
    public boolean isCardId(int id, CardView c) {
        return ids.means(id, c);
    }

    /** One of Forge's texts for this player, without the ids of cards they may not identify. */
    public String text(String forgeText) {
        return ids.text(forgeText);
    }

    private EntityRef cardRef(CardView c) {
        return EntityRef.card(cardId(c));
    }

    public GameState snapshot() {
        long start = ids.now();
        GameState state = currentState();
        ids.dropUnusedSince(start);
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
                cards(p.getCards(ZoneType.Battlefield)),
                cards(p.getCards(ZoneType.Graveyard)),
                cards(p.getCards(ZoneType.Exile)),
                cards(p.getCards(ZoneType.Command)),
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
        return CardColors.letters(ColorSet.fromMask(seenColors.getOrDefault(p.getId(), 0)));
    }

    /** Remembers the colours of a card this player may see, for its owner. */
    private void noteColors(CardView c) {
        if (c != null && c.getOwner() != null && gui.mayView(c)) {
            seenColors.merge(c.getOwner().getId(), CardColors.shownBy(c), (a, b) -> a | b);
        }
    }

    /** All cards of a public zone; each one still goes through mayView. */
    private List<CardState> cards(Iterable<CardView> zone) {
        List<CardState> out = new ArrayList<>();
        if (zone != null) {
            for (CardView c : zone) {
                out.add(card(c));
            }
        }
        return out;
    }

    /** Only the cards of a hidden zone (hand) that Forge lets this player see. */
    private List<CardState> visibleCards(Iterable<CardView> zone) {
        List<CardState> out = new ArrayList<>();
        if (zone != null) {
            for (CardView c : zone) {
                if (gui.mayView(c)) {
                    out.add(card(c));
                }
            }
        }
        return out;
    }

    public CardState card(CardView c) {
        String zone = zoneName(c.getZone());
        Integer owner = id(c.getOwner());
        Integer controller = id(c.getController());
        if (!gui.mayView(c)) {
            return new CardState(
                    cardId(c),
                    true,
                    zone,
                    owner,
                    controller,
                    null,
                    null,
                    null,
                    null,
                    null,
                    null,
                    null,
                    null,
                    null,
                    c.isTapped(),
                    c.isFaceDown(),
                    false,
                    false,
                    0,
                    null,
                    Map.of(),
                    List.of(),
                    false,
                    null,
                    null,
                    null,
                    null,
                    null,
                    List.of(),
                    List.of());
        }
        noteColors(c);
        CardStateView s = c.getCurrentState();
        boolean creature = s.getType() != null && s.getType().isCreature();
        // Forge fills Loyalty with "0" for every permanent on the battlefield; only planeswalkers have one.
        boolean planeswalker = s.getType() != null && s.getType().isPlaneswalker();
        return new CardState(
                cardId(c),
                false,
                zone,
                owner,
                controller,
                s.getName(),
                s.getManaCost() == null ? null : s.getManaCost().toString(),
                s.getType() == null ? null : s.getType().toString(),
                text(c, s),
                creature ? s.getPower() : null,
                creature ? s.getToughness() : null,
                planeswalker ? s.getLoyalty() : null,
                // A face-down card's set would hint at the card below (phase 050), like its image; the owner does not
                // need it either.
                c.isFaceDown() ? null : s.getSetCode(),
                imageKey(c),
                c.isTapped(),
                c.isFaceDown(),
                c.isSick(),
                c.isToken(),
                c.getDamage(),
                c.getAttachedTo() == null ? null : cardId(c.getAttachedTo()),
                counters(c.getCounters()),
                keywords(s.getKeywords()),
                c.isEmblem(),
                otherFace(c),
                currentText(s),
                // Like the set code: a face-down card's rarity would hint at the card below.
                c.isFaceDown() || s.getRarity() == null ? null : s.getRarity().toString(),
                c.isSplitCard() && !c.isFaceDown()
                        ? CardFrame.split(c.getLeftSplitState(), c.getRightSplitState())
                        : CardFrame.colors(s),
                layout(c),
                parts(c),
                exiledCardIds(c));
    }

    /**
     * The card's other face, if this player may see it (phase 054). Two cases, both decided by Forge's visibility:
     * a double-faced card (transforming, meld or modal) shows its other side to everybody who sees the card
     * (IMayViewCards.mayFlip); a face-down card shows its real face only to players Forge lets look at it
     * (CardView.canFaceDownBeShownTo: its controller, or a player with a "look at" effect). Split, adventure and
     * flip cards carry both halves on one printed card, so they get no other face here.
     */
    private CardFace otherFace(CardView c) {
        CardStateView alt = c.getAlternateState();
        if (alt == null || !gui.mayView(c)) {
            return null;
        }
        if (c.isFaceDown()) {
            // Checked here directly: AbstractGuiGame.mayFlip allows any face-down card while no current player is set.
            if (!maySeeFace(c)) {
                return null;
            }
        } else if (!(c.isDoubleFacedCard() || c.isModalCard()) || !gui.mayFlip(c)) {
            return null;
        }
        return face(alt);
    }

    /** One face or half of a card as CardFace; the caller has already checked that the player may see it. */
    private CardFace face(CardStateView f) {
        boolean creature = f.getType() != null && f.getType().isCreature();
        boolean planeswalker = f.getType() != null && f.getType().isPlaneswalker();
        return new CardFace(
                f.getName(),
                f.getManaCost() == null ? null : f.getManaCost().toString(),
                f.getType() == null ? null : f.getType().toString(),
                f.getOracleText(),
                creature ? f.getPower() : null,
                creature ? f.getToughness() : null,
                planeswalker ? f.getLoyalty() : null,
                faceImageKey(f),
                keywords(f.getKeywords()),
                CardFrame.colors(f));
    }

    /**
     * Whether the printed card has two halves, told apart as Forge's own card renderer does (FCardImageRenderer):
     * a split card, or a card with a secondary state (adventure, omen) or a prepared spell. Null for a face-down
     * card, whose halves would name the card below.
     */
    private static String layout(CardView c) {
        if (c.isFaceDown()) {
            return null;
        }
        if (c.isSplitCard() && c.getLeftSplitState() != null && c.getRightSplitState() != null) {
            return "split";
        }
        if ((c.hasSecondaryState() || c.hasPreparedSpell()) && c.getAlternateState() != null) {
            return "adventure";
        }
        return null;
    }

    /**
     * The cards this card has exiled that are still in exile (phase 068), as Forge's own card detail lists them
     * (CardView.getExiledCards). Only ids: the cards themselves come with their exile zone, filtered there like
     * every zone, under the same id (a substitute for a card this player may not identify, phase 087).
     */
    private List<Integer> exiledCardIds(CardView c) {
        List<Integer> out = new ArrayList<>();
        for (CardView exiled : c.getExiledCards()) {
            if (exiled != null && exiled.getZone() == ZoneType.Exile) {
                out.add(cardId(exiled));
            }
        }
        return out;
    }

    /** The halves for layout(c), in printed order; the card itself was already checked with mayView. */
    private List<CardFace> parts(CardView c) {
        String layout = layout(c);
        if ("split".equals(layout)) {
            return List.of(face(c.getLeftSplitState()), face(c.getRightSplitState()));
        }
        if ("adventure".equals(layout)) {
            CardStateView card = c.getState(false);
            CardStateView adventure = c.getState(true);
            // On its adventure (cast as one, or in exile after it) the shown state is the adventure itself.
            if (card.getState() == CardStateName.Secondary || card.getState() == CardStateName.PreparedSpell) {
                CardStateView swap = card;
                card = adventure;
                adventure = swap;
            }
            return List.of(face(card), face(adventure));
        }
        return List.of();
    }

    /** Image id of one face for this player (phase 054); the caller has already checked that the face may be seen. */
    private String faceImageKey(CardStateView face) {
        PlayerView you = you();
        if (images == null || you == null) {
            return null;
        }
        return images.idFor(face.getImageKey(List.of(you)));
    }

    /**
     * The card's text as it is now (phase 056): Forge's rules text and ability text of the shown face, the two parts
     * of CardView.getText() that describe the card itself. The ability text is built from the abilities the card has
     * right now, so it includes abilities gained or lost during the game. The rest of getText() is left out on
     * purpose: its "Remembered" list names cards by CardView.toString, which also names cards in hidden zones (only
     * face-down cards are masked there). Null when Forge has no text. Forge adds HTML for disabled triggers only when
     * the game rule useGrayText is on; the gateway never switches it on.
     */
    private String currentText(CardStateView s) {
        String rules = s.getRulesText();
        String abilities = s.getAbilityText();
        StringBuilder text = new StringBuilder();
        if (rules != null && !rules.isBlank()) {
            text.append(rules.strip()).append("\r\n\r\n");
        }
        if (abilities != null) {
            text.append(abilities.strip());
        }
        String result = text.toString().strip();
        return result.isEmpty() ? null : text(result);
    }

    /**
     * The card's rules text: Forge's Oracle text. Emblems and other effects in the command zone have none; for
     * them it is the text Forge's own card view composes from their abilities (phase 046).
     */
    private String text(CardView c, CardStateView s) {
        String oracle = s.getOracleText();
        if ((oracle == null || oracle.isBlank()) && c.getZone() == ZoneType.Command) {
            String composed = c.getText();
            return composed == null ? oracle : text(composed).strip();
        }
        return oracle;
    }

    /**
     * The keywords of the shown face as Forge titles and explains them, in Forge's order. Skips keywords without
     * a title (Forge's internal UNDEFINED ones) and lists the same title and text once (phase 025).
     */
    static List<KeywordState> keywords(KeywordCollectionView keywords) {
        // LinkedHashSet: a set that keeps the order in which entries were added.
        Set<KeywordState> out = new LinkedHashSet<>();
        if (keywords != null) {
            for (KeywordView k : keywords) {
                String title = k.title();
                if (k.keyword() != Keyword.UNDEFINED && title != null && !title.isBlank()) {
                    String reminder = k.reminderText() == null ? "" : k.reminderText();
                    String doubled = doubledFrom(k, title);
                    if (doubled != null) {
                        String single = doubled.substring("from ".length());
                        title = title.replace(doubled, single);
                        reminder = reminder.replace(doubled, single);
                    }
                    out.add(new KeywordState(title.strip(), reminder.strip()));
                }
            }
        }
        return List.copyOf(out);
    }

    /**
     * Forge 2.0.16 text bug: a keyword written as "Protection from red" (card scripts, ProtectEffect) keeps "from
     * red" as its type, so the title reads "Protection from from red" and the reminder "... by from red" (same for
     * Hexproof). Returns that "from red" when Forge's title has the doubled word, else null. Only the shown text is
     * mended; the keyword itself stays Forge's. Drop this once Forge fixes KeywordWithType.parse.
     */
    private static String doubledFrom(KeywordView k, String title) {
        String original = k.original();
        String prefix = k.keyword() + " ";
        if (original == null || !title.contains("from from ") || !original.startsWith(prefix + "from ")) {
            return null;
        }
        return original.substring(prefix.length());
    }

    /**
     * The image id of the card's current face for this player, or null. Same visibility as the name:
     * nothing unless Forge's mayView allows it, and nothing for face-down cards (the client draws its
     * own card back there; Forge's own face-down key would only say "morph", "manifest", ...).
     * Which printing and face it is comes from Forge's image key (getImageKey with this player as viewer).
     */
    private String imageKey(CardView c) {
        PlayerView you = you();
        if (images == null || c == null || (you == null && !forSpectators) || c.isFaceDown() || !gui.mayView(c)) {
            return null;
        }
        CardStateView s = c.getCurrentState();
        if (s == null) {
            return null;
        }
        // Spectators (phase 051) see a card only when every player may: the key as all of them see it.
        Iterable<PlayerView> viewers =
                you != null ? List.of(you) : gui.getGameView().getPlayers();
        return images.idFor(s.getImageKey(viewers));
    }

    private StackItemState stackItem(StackItemView item) {
        noteColors(item.getSourceCard());
        return new StackItemState(
                item.getId(),
                text(item.getText()),
                item.getSourceCard() == null ? null : cardId(item.getSourceCard()),
                imageKey(item.getSourceCard()),
                id(item.getActivatingPlayer()),
                stackTargets(item),
                autoYields.stateOf(item));
    }

    /** Targets as Forge's StackItemView reports them (cards, players, other stack items). */
    private List<EntityRef> stackTargets(StackItemView item) {
        List<EntityRef> out = new ArrayList<>();
        addRefs(out, item.getTargetCards());
        addRefs(out, item.getTargetPlayers());
        addRefs(out, item.getTargetStackItems());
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
            if (!listed(attacker)) {
                continue;
            }
            List<Integer> blockers = new ArrayList<>();
            FCollection<CardView> confirmed = combat.getBlockers(attacker);
            FCollection<CardView> planned = combat.getPlannedBlockers(attacker); // includes the confirmed ones
            if (planned != null) {
                for (CardView b : planned) {
                    boolean visible = (confirmed != null && confirmed.contains(b)) || isYours(b);
                    if (visible && listed(b)) {
                        blockers.add(cardId(b));
                    }
                }
            }
            attackers.add(new AttackerState(cardId(attacker), ref(combat.getDefender(attacker)), blockers));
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
        List<Integer> cards = new ArrayList<>();
        Map<Integer, CardState> shown = new LinkedHashMap<>();
        for (CardView c : s.cards()) {
            if (listed(c)) {
                cards.add(cardId(c));
            } else if (gui.mayView(c)) {
                cards.add(cardId(c));
                shown.put(cardId(c), card(c));
            }
        }
        for (CardView c : revealed) {
            if (gui.mayView(c) && !shown.containsKey(cardId(c))) {
                shown.put(cardId(c), card(c));
            }
        }
        List<EntityRef> targets = new ArrayList<>();
        addRefs(targets, s.targets());
        List<EntityRef> chosen = new ArrayList<>();
        for (TrackableObject o : s.chosen()) {
            EntityRef r = o instanceof CardView c && shown.containsKey(cardId(c)) ? cardRef(c) : ref(o);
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
                dedupe(cards),
                s.min(),
                s.max(),
                targets,
                chosen,
                actionable,
                autoTap,
                List.copyOf(shown.values()),
                DropTargetFinder.find(gui.getGameController(), actionable, this::ref));
    }

    private List<Integer> cardIds(Iterable<CardView> cards) {
        List<Integer> out = new ArrayList<>();
        if (cards != null) {
            for (CardView c : cards) {
                if (c != null && listed(c)) {
                    out.add(cardId(c));
                }
            }
        }
        return out;
    }

    private void addRefs(List<EntityRef> out, Iterable<? extends TrackableObject> objects) {
        if (objects == null) {
            return;
        }
        for (TrackableObject o : objects) {
            EntityRef r = ref(o);
            if (r != null && !out.contains(r)) {
                out.add(r);
            }
        }
    }

    /** Card, player or stack item as a reference; null for anything else and for cards not in this player's state. */
    private EntityRef ref(Object o) {
        if (o instanceof CardView c) {
            return listed(c) ? cardRef(c) : null;
        }
        if (o instanceof PlayerView p) {
            return EntityRef.player(p.getId());
        }
        if (o instanceof StackItemView si) {
            return EntityRef.stack(si.getId());
        }
        return null;
    }

    /**
     * Whether this card's id is part of this player's state (see snapshot): public zones and the
     * stack always, hand cards only if Forge lets this player see them, library and others never.
     * Keeps selection, targets and combat from revealing ids of cards the player cannot know about.
     * The one exception are the cards Forge shows for a choice, see selection.
     */
    private boolean listed(CardView c) {
        ZoneType z = c.getZone();
        if (z == null) {
            return false;
        }
        return switch (z) {
            case Battlefield, Graveyard, Exile, Command, Stack -> true;
            case Hand -> gui.mayView(c);
            default -> false;
        };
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

    /** Forge's own counter names as they are ("+1/+1", "Charge", "Flying"); the client may translate them. */
    static Map<String, Integer> counters(Multiset<CounterType> counters) {
        Map<String, Integer> out = new LinkedHashMap<>();
        if (counters != null) {
            for (Multiset.Entry<CounterType> e : counters.entrySet()) {
                out.put(e.getElement().getName(), e.getCount());
            }
        }
        return out;
    }

    // ------------------------------------------------------------------ options for requests

    /** A choice option for any object Forge offers (cards, players, abilities, strings, ...). */
    public ChoiceOption option(Object o, String displayOverride) {
        if (o instanceof CardView c) {
            String label = displayOverride != null
                    ? displayOverride
                    : gui.mayView(c) ? c.getCurrentState().getName() : null;
            return new ChoiceOption(gui.mayView(c) ? text(label) : null, cardRef(c));
        }
        if (o instanceof PlayerView p) {
            return new ChoiceOption(
                    displayOverride != null ? displayOverride : p.getName(), EntityRef.player(p.getId()));
        }
        if (o instanceof SpellAbilityView sa) {
            return new ChoiceOption(
                    text(displayOverride != null ? displayOverride : sa.toString()),
                    sa.getHostCard() == null ? null : cardRef(sa.getHostCard()));
        }
        if (o instanceof GameEntityView e) {
            return new ChoiceOption(displayOverride != null ? displayOverride : e.getName(), null);
        }
        if (o instanceof MagicColor.Color color) {
            // Forge's colour choices (PlayerControllerHuman.chooseColor, chooseColors) offer the colours themselves;
            // without a label of our own the option would read like the enum constant ("WHITE").
            return new ChoiceOption(
                    displayOverride != null ? displayOverride : color.getTranslatedName(), null, color.getShortName());
        }
        String label = text(displayOverride != null ? displayOverride : String.valueOf(o));
        return new ChoiceOption(label, null, o instanceof String type ? basicLandMana(type) : null);
    }

    /**
     * The mana symbol of a basic land type (phase 056): Forge's type choices (chooseSomeType) offer the types as
     * plain strings, Forge's own type names ("Plains", …, not translated), and Forge's MagicColor.Color knows which
     * colour each basic land type belongs to. Null for every other string.
     */
    private static String basicLandMana(String type) {
        for (MagicColor.Color color : MagicColor.Color.values()) {
            if (type.equals(color.getBasicLandType())) {
                return color.getShortName();
            }
        }
        return null;
    }

    /**
     * The details of the cards among a choice's options that are not part of the state (library, sideboard), if
     * Forge shows them to this player: for a reveal it does so only for the time of the choice. Other options
     * (players, abilities, texts, cards in the state or hidden) are skipped.
     */
    public List<CardState> shownCards(List<?> options) {
        Map<Integer, CardState> shown = new LinkedHashMap<>();
        for (Object o : options) {
            if (o instanceof CardView c && !listed(c) && gui.mayView(c)) {
                shown.putIfAbsent(cardId(c), card(c));
            }
        }
        return List.copyOf(shown.values());
    }

    /**
     * For a choice between options: {@link #shownCards}, plus the card whose modes or abilities are the options
     * (e.g. Windcrag Siege: "Mardu" or "Jeskai"), so the client can show its text beside them. While such a card is
     * cast or enters it lies on the stack, and the state has no details of cards there.
     */
    public List<CardState> shownForChoice(List<?> options) {
        Map<Integer, CardState> shown = new LinkedHashMap<>();
        for (CardState c : shownCards(options)) {
            shown.put(c.id(), c);
        }
        for (Object o : options) {
            CardView host = o instanceof SpellAbilityView sa ? sa.getHostCard() : null;
            if (host != null && !detailsInState(host) && gui.mayView(host)) {
                shown.putIfAbsent(cardId(host), card(host));
            }
        }
        return List.copyOf(shown.values());
    }

    private boolean detailsInState(CardView c) {
        return listed(c) && c.getZone() != ZoneType.Stack;
    }

    /** Those of the cards this player may see (Forge's mayView). */
    public List<CardView> onlyVisible(Iterable<CardView> cards) {
        List<CardView> visible = new ArrayList<>();
        for (CardView c : cards) {
            if (gui.mayView(c)) {
                visible.add(c);
            }
        }
        return visible;
    }

    /** Which of the abilities Forge offers for one card this player cannot play now, see AbilityChoice. */
    public List<Integer> unplayableAbilities(List<?> abilities) {
        return AbilityChoice.unplayable(gui.getGameController(), abilities);
    }

    /** An offered ability's text with its mana cost where Forge's text has none, see AbilityChoice; else null. */
    public String abilityWithManaCost(Object ability) {
        return AbilityChoice.withManaCost(gui.getGameController(), ability);
    }

    /** The card's id for this player (see cardId) if they may see it (Forge's mayView), else null. */
    public Integer visibleCardId(CardView c) {
        return c != null && gui.mayView(c) ? Integer.valueOf(cardId(c)) : null;
    }

    // ------------------------------------------------------------------ id -> view (only objects the player knows)

    /**
     * Finds the card a click is meant for, or null if this player cannot know the id (also Forge's own id of a card
     * they may not identify). A card that lies
     * face down in front of everybody (e.g. foretold, in exile) counts although its face is hidden:
     * whether a click on it means anything is Forge's decision.
     */
    public CardView findClickableCard(int cardId) {
        GameView game = gui.getGameView();
        if (game == null) {
            return null;
        }
        ZoneType[] zones = {
            ZoneType.Battlefield,
            ZoneType.Hand,
            ZoneType.Graveyard,
            ZoneType.Exile,
            ZoneType.Command,
            ZoneType.Library,
            ZoneType.Flashback
        };
        for (PlayerView p : game.getPlayers()) {
            for (ZoneType z : zones) {
                Iterable<CardView> cards = p.getCards(z);
                if (cards == null) {
                    continue;
                }
                for (CardView c : cards) {
                    if (isCardId(cardId, c)) {
                        return listed(c) || gui.mayView(c) ? c : null;
                    }
                }
            }
        }
        // Cards offered for the current choice from a zone not searched above, e.g. the sideboard.
        for (CardView c : gui.getSelection().cards()) {
            if (isCardId(cardId, c) && gui.mayView(c)) {
                return c;
            }
        }
        if (game.getStack() != null) {
            for (StackItemView item : game.getStack()) {
                CardView c = item.getSourceCard();
                if (c != null && isCardId(cardId, c) && gui.mayView(c)) {
                    return c;
                }
            }
        }
        return null;
    }

    /** The stack item with this id, or null. Stack items are public, no visibility check needed. */
    public StackItemView findStackItem(int stackId) {
        GameView game = gui.getGameView();
        if (game == null || game.getStack() == null) {
            return null;
        }
        for (StackItemView item : game.getStack()) {
            if (item.getId() == stackId) {
                return item;
            }
        }
        return null;
    }

    public PlayerView findPlayer(int playerId) {
        GameView game = gui.getGameView();
        if (game == null) {
            return null;
        }
        for (PlayerView p : game.getPlayers()) {
            if (p.getId() == playerId) {
                return p;
            }
        }
        return null;
    }

    // ------------------------------------------------------------------ helpers

    static String zoneName(ZoneType z) {
        if (z == null) {
            return "other";
        }
        return switch (z) {
            case Battlefield, Hand, Graveyard, Exile, Command, Library, Stack ->
                z.name().toLowerCase(Locale.ROOT);
            default -> "other";
        };
    }

    private static Integer id(PlayerView p) {
        return p == null ? null : p.getId();
    }
}
