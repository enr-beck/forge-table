package forgetable.gateway.draft;

import java.util.List;

import forge.deck.Deck;
import forge.deck.DeckSection;
import forge.gamemodes.limited.BoosterDraft;
import forge.gamemodes.limited.DraftPack;
import forge.gamemodes.limited.LimitedPlayerAI;
import forge.item.PaperCard;

/**
 * Forge's AI drafter picking for a human seat (pick timer ran out, or the seat was handed to the AI).
 * The human's own Forge player cannot become an AI player mid-draft, so this stand-in gets a look at
 * the seat's pool and pack and lets Forge's LimitedPlayerAI.chooseCard decide. It never drafts itself;
 * the engine applies the pick to the human's player. ("protected" fields of the parent class, such as
 * deck and packQueue, may be used by subclasses like this one.)
 */
final class StandInDrafter extends LimitedPlayerAI {

    StandInDrafter(int seat, BoosterDraft draft) {
        super(seat, draft);
    }

    PaperCard choose(List<PaperCard> pool, DraftPack pack) {
        deck = new Deck();
        deck.getOrCreate(DeckSection.Sideboard).add(pool);
        packQueue.clear();
        packQueue.add(pack);
        try {
            return chooseCard();
        } finally {
            packQueue.clear();
        }
    }
}
