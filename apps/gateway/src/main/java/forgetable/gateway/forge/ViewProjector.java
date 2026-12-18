package forgetable.gateway.forge;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

import com.google.common.collect.Multiset;

import forge.card.MagicColor;
import forge.game.GameEntityView;
import forge.game.GameView;
import forge.game.card.CardView;
import forge.game.card.CardView.CardStateView;
import forge.game.card.CounterEnumType;
import forge.game.card.CounterType;
import forge.game.player.PlayerView;
import forge.game.spellability.SpellAbilityView;
import forge.game.spellability.StackItemView;
import forge.game.zone.ZoneType;
import forge.gamemodes.match.AbstractGuiGame;
import forgetable.gateway.protocol.CardState;
import forgetable.gateway.protocol.ChoiceOption;
import forgetable.gateway.protocol.EntityRef;
import forgetable.gateway.protocol.GameState;
import forgetable.gateway.protocol.PlayerState;
import forgetable.gateway.protocol.StackItemState;

/**
 * Turns Forge's live view objects into protocol records for ONE player.
 *
 * Hidden information: whether a card's details may be sent is decided only by Forge
 * ({@code gui.mayView(card)}). We never send library contents, never a card's alternate
 * (e.g. real face of a face-down) state, and for hidden cards only public facts.
 */
public final class ViewProjector {

    private final AbstractGuiGame gui;

    public ViewProjector(AbstractGuiGame gui) {
        this.gui = gui;
    }

    /** The player this projector works for (null before the game is wired up). */
    public PlayerView you() {
        return gui.getCurrentPlayer();
    }

    public GameState snapshot() {
        GameView game = gui.getGameView();
        PlayerView you = you();
        if (game == null) {
            return new GameState(id(you), 0, null, null, List.of(), List.of(), null, false);
        }
        List<PlayerState> players = new ArrayList<>();
        for (PlayerView p : game.getPlayers()) {
            players.add(player(p));
        }
        List<StackItemState> stack = new ArrayList<>();
        if (game.getStack() != null) {
            for (StackItemView item : game.getStack()) {
                stack.add(stackItem(item));
            }
        }
        return new GameState(
                id(you),
                game.getTurn(),
                game.getPhase() == null ? null : game.getPhase().name(),
                id(game.getPlayerTurn()),
                players,
                stack,
                null, // TODO phase 007: combat from GameView.getCombat()
                game.isGameOver());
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
                mana);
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
            return new CardState(c.getId(), true, zone, owner, controller,
                    null, null, null, null, null, null, null, null,
                    c.isTapped(), c.isFaceDown(), false, false, 0, null, Map.of());
        }
        CardStateView s = c.getCurrentState();
        boolean creature = s.getType() != null && s.getType().isCreature();
        return new CardState(
                c.getId(),
                false,
                zone,
                owner,
                controller,
                s.getName(),
                s.getManaCost() == null ? null : s.getManaCost().toString(),
                s.getType() == null ? null : s.getType().toString(),
                s.getOracleText(),
                creature ? s.getPower() : null,
                creature ? s.getToughness() : null,
                s.getLoyalty(),
                s.getSetCode(),
                c.isTapped(),
                c.isFaceDown(),
                c.isSick(),
                c.isToken(),
                c.getDamage(),
                c.getAttachedTo() == null ? null : c.getAttachedTo().getId(),
                counters(c.getCounters()));
    }

    private StackItemState stackItem(StackItemView item) {
        return new StackItemState(item.getId(), item.getText(),
                item.getSourceCard() == null ? null : item.getSourceCard().getId(),
                id(item.getActivatingPlayer()),
                List.of()); // TODO phase 007: targets from StackItemView
    }

    private static Map<String, Integer> counters(Multiset<CounterType> counters) {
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
            String label = displayOverride != null ? displayOverride
                    : gui.mayView(c) ? c.getCurrentState().getName() : null;
            return new ChoiceOption(gui.mayView(c) ? label : null, EntityRef.card(c.getId()));
        }
        if (o instanceof PlayerView p) {
            return new ChoiceOption(displayOverride != null ? displayOverride : p.getName(), EntityRef.player(p.getId()));
        }
        if (o instanceof SpellAbilityView sa) {
            return new ChoiceOption(displayOverride != null ? displayOverride : sa.toString(),
                    sa.getHostCard() == null ? null : EntityRef.card(sa.getHostCard().getId()));
        }
        if (o instanceof GameEntityView e) {
            return new ChoiceOption(displayOverride != null ? displayOverride : e.getName(), null);
        }
        return new ChoiceOption(displayOverride != null ? displayOverride : String.valueOf(o), null);
    }

    // ------------------------------------------------------------------ id -> view (only visible objects)

    /** Finds a card by id among the cards this player may see, or null. */
    public CardView findVisibleCard(int cardId) {
        GameView game = gui.getGameView();
        if (game == null) {
            return null;
        }
        ZoneType[] zones = {ZoneType.Battlefield, ZoneType.Hand, ZoneType.Graveyard, ZoneType.Exile,
                ZoneType.Command, ZoneType.Library, ZoneType.Flashback};
        for (PlayerView p : game.getPlayers()) {
            for (ZoneType z : zones) {
                Iterable<CardView> cards = p.getCards(z);
                if (cards == null) {
                    continue;
                }
                for (CardView c : cards) {
                    if (c.getId() == cardId) {
                        return gui.mayView(c) ? c : null;
                    }
                }
            }
        }
        if (game.getStack() != null) {
            for (StackItemView item : game.getStack()) {
                CardView c = item.getSourceCard();
                if (c != null && c.getId() == cardId && gui.mayView(c)) {
                    return c;
                }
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
            case Battlefield, Hand, Graveyard, Exile, Command, Library, Stack -> z.name().toLowerCase(Locale.ROOT);
            default -> "other";
        };
    }

    private static Integer id(PlayerView p) {
        return p == null ? null : p.getId();
    }
}
