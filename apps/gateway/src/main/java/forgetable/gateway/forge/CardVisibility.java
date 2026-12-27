package forgetable.gateway.forge;

import forge.game.card.CardView;
import forge.game.player.PlayerView;
import forge.game.spellability.StackItemView;
import forge.game.zone.ZoneType;
import forge.gamemodes.match.AbstractGuiGame;
import forge.trackable.TrackableObject;
import forgetable.gateway.protocol.EntityRef;
import java.util.ArrayList;
import java.util.List;

/**
 * What ONE player may know about cards, and under which id. The only place that decides this, and it decides by asking
 * Forge ({@code gui.mayView(card)}, {@code canFaceDownBeShownTo}); the classes that build messages ask here.
 */
final class CardVisibility {

    private final AbstractGuiGame gui;
    /** For spectators (phase 051): no player of their own, so the gui's mayView alone decides (SpectatorFeed). */
    private final boolean forSpectators;

    private final CardIds ids;

    CardVisibility(AbstractGuiGame gui, boolean forSpectators) {
        this.gui = gui;
        this.forSpectators = forSpectators;
        this.ids = new CardIds(() -> gui == null ? null : gui.getGameView(), this::mayIdentify);
    }

    /** The player this is about (null for spectators and before the game is wired up). */
    PlayerView you() {
        return gui.getCurrentPlayer();
    }

    boolean forSpectators() {
        return forSpectators;
    }

    CardIds ids() {
        return ids;
    }

    /** Forge's answer whether this player may see the card (a face-down creature counts: as the 2/2 it is). */
    boolean mayView(CardView c) {
        return gui.mayView(c);
    }

    /** Forge's answer whether this player may see the other side of a double-faced card. */
    boolean mayFlip(CardView c) {
        return gui.mayFlip(c);
    }

    /**
     * Whether this viewer may know which card this is. Forge's mayView alone does not say so: it also lets everybody see
     * a face-down creature, as the nameless 2/2 it is. Spectators never look below a face-down card, as in
     * SpectatorFeed.
     */
    private boolean mayIdentify(CardView c) {
        return mayView(c) && (!c.isFaceDown() || maySeeFace(c));
    }

    /** Whether this player may look at the real face of a face-down card (Forge's canFaceDownBeShownTo). */
    boolean maySeeFace(CardView faceDown) {
        PlayerView you = you();
        return !forSpectators && you != null && faceDown.canFaceDownBeShownTo(you);
    }

    /** The id under which this player knows the card: Forge's, or a substitute if they may not identify it. */
    int cardId(CardView c) {
        return ids.idOf(c);
    }

    /** Whether an id this player sent means this card. */
    boolean isCardId(int id, CardView c) {
        return ids.means(id, c);
    }

    /** One of Forge's texts for this player, without the ids of cards they may not identify. */
    String text(String forgeText) {
        return ids.text(forgeText);
    }

    /** The card's id for this player (see cardId) if they may see it (Forge's mayView), else null. */
    Integer visibleCardId(CardView c) {
        return c != null && mayView(c) ? Integer.valueOf(cardId(c)) : null;
    }

    /**
     * Whether this card's id is part of this player's state (see ViewProjector.snapshot): public zones and the
     * stack always, hand cards only if Forge lets this player see them, library and others never.
     * Keeps selection, targets and combat from revealing ids of cards the player cannot know about.
     * The one exception are the cards Forge shows for a choice, see ViewProjector.selection.
     */
    boolean listed(CardView c) {
        ZoneType z = c.getZone();
        if (z == null) {
            return false;
        }
        return switch (z) {
            case Battlefield, Graveyard, Exile, Command, Stack -> true;
            case Hand -> mayView(c);
            default -> false;
        };
    }

    EntityRef cardRef(CardView c) {
        return EntityRef.card(cardId(c));
    }

    /** Card, player or stack item as a reference; null for anything else and for cards not in this player's state. */
    EntityRef ref(Object o) {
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

    void addRefs(List<EntityRef> out, Iterable<? extends TrackableObject> objects) {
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

    /** Those of the cards this player may see (Forge's mayView). */
    List<CardView> onlyVisible(Iterable<CardView> cards) {
        List<CardView> visible = new ArrayList<>();
        for (CardView c : cards) {
            if (mayView(c)) {
                visible.add(c);
            }
        }
        return visible;
    }
}
