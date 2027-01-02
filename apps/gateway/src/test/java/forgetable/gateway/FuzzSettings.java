package forgetable.gateway;

import java.nio.file.Path;
import java.time.Duration;

/**
 * Limits and seeds of the fuzz test (phase 037), all from -D properties with their defaults here only. They are
 * test parameters, not operational limits of the gateway, so they are not in Config. Example:
 * {@code mvn -q test -Dtest=FuzzTest -Dfuzz.games=200 -Dfuzz.seed=random}.
 *
 * <p>Java note: a record is a small class whose fields are fixed in the constructor; Java writes the getters
 * (e.g. {@code games()}) itself.
 *
 * @param games         constructed games per run
 * @param commanderGames Commander games per run (two bots, AI for the other seats; phase 050)
 * @param puzzleGames   puzzle games per run (phase 053)
 * @param seed          seed of the run: every game's seeds, decks and AI level are derived from it
 * @param only          set = play only this one game (from a repeat command), games and seed are ignored
 * @param gameTime      a game that is not over by then is reported as a timeout (largeBoardStall comes on top after its warning)
 * @param maxTurns      the bot concedes after this turn (a long game is no bug, but costs time)
 * @param commanderTurns the same with three or four players, where every player's turn counts
 * @param maxPermanents the bot concedes once a player has more permanents: copies of copies (several Doubling Seasons
 *                      and Oko) grow so fast that Forge never finishes the next one and fills the memory
 * @param stall         no message from the gateway for this long while the bot has nothing to answer = stall
 * @param largeBoardStall the same once the gateway has warned of a huge board (boardLimit): Forge gets slower with
 *                      every copy, and until BoardGuard ends the game it sends nothing
 * @param quiet         the bot decides once the gateway has sent nothing for this long, see FuzzBot (50 ms like
 *                      TestClient.QUIET; the nightly run keeps the 100 ms of phase 037)
 * @param ignoredClick  a click that gets no message at all for this long was ignored by Forge: decide again
 * @param out           where failed games' transcripts and the summary go
 */
record FuzzSettings(
        int games,
        int commanderGames,
        int puzzleGames,
        long seed,
        FuzzGame.Setup only,
        Duration gameTime,
        int maxTurns,
        int commanderTurns,
        int maxPermanents,
        Duration stall,
        Duration largeBoardStall,
        Duration quiet,
        Duration ignoredClick,
        Path out) {

    static FuzzSettings fromProperties() {
        FuzzGame.Setup only = null;
        if (!System.getProperty("fuzz.gameSeed", "").isBlank()) {
            String mode = System.getProperty("fuzz.mode", FuzzGame.CONSTRUCTED).trim();
            boolean constructed = mode.equals(FuzzGame.CONSTRUCTED);
            only = new FuzzGame.Setup(
                    mode,
                    Long.parseLong(System.getProperty("fuzz.gameSeed").trim()),
                    Long.parseLong(System.getProperty("fuzz.botSeed", "1").trim()),
                    constructed
                            ? System.getProperty("fuzz.deck", "mono-red-chandra-ramp.txt")
                                    .trim()
                            : null,
                    constructed
                            ? System.getProperty("fuzz.aiDeck", "mono-green-hydra-landfall.txt")
                                    .trim()
                            : null,
                    blankToNull(System.getProperty("fuzz.aiLevel", "")),
                    mode.equals(FuzzGame.COMMANDER) ? intProperty("fuzz.seats", 4) : 2);
        }
        String seed = System.getProperty("fuzz.seed", "1").trim();
        return new FuzzSettings(
                intProperty("fuzz.games", 3),
                intProperty("fuzz.commanderGames", 1),
                intProperty("fuzz.puzzleGames", 2),
                seed.equals("random") ? System.nanoTime() % 1_000_000_000L : Long.parseLong(seed),
                only,
                Duration.ofSeconds(intProperty("fuzz.gameSeconds", 240)),
                intProperty("fuzz.maxTurns", 30),
                intProperty("fuzz.commanderTurns", 16),
                intProperty("fuzz.maxPermanents", 150),
                Duration.ofSeconds(intProperty("fuzz.stallSeconds", 15)),
                Duration.ofSeconds(intProperty("fuzz.largeBoardStallSeconds", 180)),
                Duration.ofMillis(intProperty("fuzz.quietMillis", 50)),
                Duration.ofMillis(intProperty("fuzz.ignoredClickMillis", 1500)),
                Path.of(System.getProperty("fuzz.out", "target/fuzz")));
    }

    private static int intProperty(String name, int defaultValue) {
        String value = System.getProperty(name, "").trim();
        return value.isEmpty() ? defaultValue : Integer.parseInt(value);
    }

    private static String blankToNull(String s) {
        return s == null || s.isBlank() ? null : s.trim();
    }
}
