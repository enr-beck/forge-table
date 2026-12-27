package forgetable.gateway.server;

import forge.deck.Deck;
import forge.deck.DeckgenUtil;
import forge.game.GameType;
import forgetable.gateway.deck.ForgeDecks;
import forgetable.gateway.deck.GameModes;
import forgetable.gateway.deck.PreconDecks;
import java.io.IOException;
import java.nio.file.Path;
import java.util.List;
import java.util.Random;

/** The decks Forge's AI players bring to a room. */
final class AiDecks {

    /** How often Forge may build a random deck with a commander before the room is refused. */
    private static final int GENERATION_TRIES = 10;

    private final Path defaultDeck;
    private final Random random;

    /** defaultDeck: the AI's deck in Constructed (FT_AI_DECK). */
    AiDecks(Path defaultDeck, Random random) {
        this.defaultDeck = defaultDeck;
        this.random = random;
    }

    /**
     * The AI's deck: the text, or (null) the gateway's default (FT_AI_DECK; in Commander a random commander precon; in
     * Brawl, Oathbreaker and Tiny Leaders a deck Forge builds around a random commander of that format, as its own
     * "random deck" does, since Forge has no precons for them).
     */
    Deck choose(String deckText, GameType mode) {
        if (GameModes.hasFixedDeck(mode)) {
            return GameModes.fixedDeck(mode);
        }
        try {
            Deck deck;
            if (deckText != null) {
                deck = ForgeDecks.fromClientText("AI", deckText);
            } else if (mode == GameType.Commander) {
                List<String> precons = PreconDecks.commanderTexts();
                deck = ForgeDecks.fromText("AI", precons.get(random.nextInt(precons.size())));
            } else if (GameModes.isCommanderType(mode)) {
                deck = generated(mode);
            } else {
                deck = ForgeDecks.fromFile(defaultDeck);
            }
            if (deck.getMain().countAll() == 0) {
                throw new RoomException("invalid_deck", "The AI deck is empty.");
            }
            String problem = GameModes.deckProblem(deck, mode);
            if (problem != null) {
                throw new RoomException("invalid_deck", "AI deck: " + problem);
            }
            return deck;
        } catch (IllegalArgumentException | IOException e) {
            throw new RoomException("invalid_deck", e.getMessage());
        }
    }

    /**
     * A deck Forge builds around a random commander of the format (Forge's "random deck"). Forge's generator now and
     * then adds a card Forge's own deck check refuses (seen: Gleemox in Oathbreaker), so it builds another one until
     * a deck passes that check; the verdict stays Forge's.
     */
    private static Deck generated(GameType mode) {
        Deck deck = null;
        for (int i = 0; i < GENERATION_TRIES; i++) {
            deck = DeckgenUtil.generateCommanderDeck(true, mode);
            if (GameModes.deckProblem(deck, mode) == null) {
                return deck;
            }
        }
        return deck; // choose names Forge's problem with the last one
    }
}
