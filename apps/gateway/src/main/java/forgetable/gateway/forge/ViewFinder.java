package forgetable.gateway.forge;

import forge.game.GameView;
import forge.game.card.CardView;
import forge.game.player.PlayerView;
import forge.game.spellability.StackItemView;
import forge.game.zone.ZoneType;
import forge.gamemodes.match.AbstractGuiGame;

/** Finds Forge's object for an id the browser sent; only objects this player knows. */
public final class ViewFinder {

    private final AbstractGuiGame gui;
    private final CardVisibility visibility;

    ViewFinder(AbstractGuiGame gui, CardVisibility visibility) {
        this.gui = gui;
        this.visibility = visibility;
    }

    /**
     * Finds the card a click is meant for, or null if this player cannot know the id (also Forge's own id of a card
     * they may not identify). A card that lies face down in front of everybody (e.g. foretold, in exile) counts
     * although its face is hidden: whether a click on it means anything is Forge's decision.
     */
    public CardView clickableCard(int cardId) {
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
                    if (visibility.isCardId(cardId, c)) {
                        return visibility.listed(c) || visibility.mayView(c) ? c : null;
                    }
                }
            }
        }
        // Cards offered for the current choice from a zone not searched above, e.g. the sideboard.
        for (CardView c : gui.getSelection().cards()) {
            if (visibility.isCardId(cardId, c) && visibility.mayView(c)) {
                return c;
            }
        }
        if (game.getStack() != null) {
            for (StackItemView item : game.getStack()) {
                CardView c = item.getSourceCard();
                if (c != null && visibility.isCardId(cardId, c) && visibility.mayView(c)) {
                    return c;
                }
            }
        }
        return null;
    }

    /** The stack item with this id, or null. Stack items are public, no visibility check needed. */
    public StackItemView stackItem(int stackId) {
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

    public PlayerView player(int playerId) {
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
}
