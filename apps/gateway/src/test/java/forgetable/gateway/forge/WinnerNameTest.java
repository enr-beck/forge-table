package forgetable.gateway.forge;

import static org.junit.jupiter.api.Assertions.assertEquals;

import forge.LobbyPlayer;
import forge.deck.Deck;
import forge.game.Game;
import forge.game.GameEndReason;
import forge.game.GameRules;
import forge.game.GameType;
import forge.game.Match;
import forge.game.player.Player;
import forge.game.player.RegisteredPlayer;
import forge.player.GamePlayerUtil;
import forgetable.gateway.Config;
import java.util.List;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;

/**
 * The winner's name in gameOver (phase 053's known limit): puzzle rooms seat their human as Forge's single GUI lobby
 * player and rename it when the next puzzle starts, so the name must come from the game, not from the lobby player.
 */
class WinnerNameTest {

    @BeforeAll
    static void initForge() {
        ForgeBootstrap.init(Config.forgeAssetsDir());
    }

    @Test
    void theWinnerKeepsTheNameTheGameBeganWith() {
        LobbyPlayer gui = GamePlayerUtil.getGuiPlayer();
        String before = gui.getName();
        try {
            gui.setName("Alice");
            RegisteredPlayer alice = new RegisteredPlayer(new Deck());
            alice.setPlayer(gui);
            RegisteredPlayer ai = new RegisteredPlayer(new Deck());
            ai.setPlayer(GamePlayerUtil.createAiPlayer("Puzzle (AI)", 1, null));
            Game game = new Match(new GameRules(GameType.Puzzle), List.of(alice, ai), "test").createGame();

            gui.setName("Bob"); // another puzzle room starts while Alice is still playing

            Player aiInGame = game.getPlayers().get(1);
            aiInGame.concede();
            game.setGameOver(GameEndReason.AllOpponentsLost);
            assertEquals("Alice", JsonGuiRemote.winner(game.getView()));
        } finally {
            gui.setName(before);
        }
    }
}
