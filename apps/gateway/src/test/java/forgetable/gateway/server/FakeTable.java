package forgetable.gateway.server;

import forgetable.gateway.Config;
import forgetable.gateway.forge.ForgeBootstrap;
import forgetable.gateway.protocol.ClientMessage;
import forgetable.gateway.protocol.ServerMessage;
import forgetable.gateway.server.DraftPodTest.FakeBrowser;
import forgetable.gateway.server.DraftPodTest.Player;
import java.nio.file.Path;
import java.time.Duration;
import java.util.List;
import java.util.function.BooleanSupplier;

/**
 * Rooms with real Forge games but without a network: sessions talk to a FakeBrowser. So a test decides itself at which
 * moment a message arrives or a connection is lost.
 */
final class FakeTable implements AutoCloseable {

    /** Any legal deck: these tests are about connections, not about cards. */
    static final String DECK = "30 Mountain\n30 Raging Goblin";

    static final Duration SOON = Duration.ofSeconds(30);

    final GatewaySettings settings;
    final RoomRegistry registry;

    FakeTable(int graceSeconds, Path startState) {
        ForgeBootstrap.init(Config.forgeAssetsDir());
        settings = new GatewaySettings(
                        List.of(),
                        65536,
                        1000,
                        1000,
                        45,
                        900,
                        graceSeconds,
                        20,
                        1800,
                        300,
                        2000,
                        10,
                        Path.of("../../decks/backup/green-stompy.txt")
                                .toAbsolutePath()
                                .normalize(),
                        Path.of("no-web-dir"))
                .withStartState(startState);
        registry = new RoomRegistry(settings, null, new DraftSettings(Config.draftDefaultSet(), 8, 0, 4, 2, 2000));
    }

    Player connect() {
        return connect(new FakeBrowser());
    }

    Player connect(FakeBrowser browser) {
        return new Player(new Session(browser, registry, settings), browser);
    }

    /** Opens a room and seats this many people (one leaves a seat free); the first is the host. No deck chosen yet. */
    Player[] room(String mode, int people) {
        Player[] players = new Player[people];
        for (int i = 0; i < people; i++) {
            players[i] = connect();
            if (i == 0) {
                players[0].send(
                        new ClientMessage.CreateRoom("Player 1", "human", null, null, mode, Math.max(2, people)));
            } else {
                String code = joined(players[0]).roomCode();
                players[i].send(new ClientMessage.JoinRoom(code, "Player " + (i + 1)));
            }
        }
        return players;
    }

    /** Everybody chooses this deck and is ready, so the gateway starts the game. */
    static void start(Player[] players, String deck) {
        for (Player player : players) {
            player.send(new ClientMessage.SetDeck(deck));
            player.send(new ClientMessage.SetReady(true));
        }
    }

    static ServerMessage.Joined joined(Player player) {
        return player.browser().last(ServerMessage.Joined.class);
    }

    Room roomOf(Player player) {
        return registry.resume(joined(player).token()).room();
    }

    Seat seatOf(Player player) {
        return registry.resume(joined(player).token()).seat();
    }

    /** Waits until the condition holds; fails after SOON. */
    static void await(String what, BooleanSupplier condition) throws InterruptedException {
        long until = System.nanoTime() + SOON.toNanos();
        while (!condition.getAsBoolean()) {
            if (System.nanoTime() > until) {
                throw new AssertionError("not within " + SOON + ": " + what);
            }
            Thread.sleep(5);
        }
    }

    @Override
    public void close() {
        registry.shutdown();
    }
}
