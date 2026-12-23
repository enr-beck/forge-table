package forgetable.gateway;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertSame;
import static org.junit.jupiter.api.Assertions.assertTrue;

import forge.game.Game;
import forge.game.card.Card;
import forge.game.player.Player;
import forge.game.undo.GameMemento;
import forge.game.zone.PlayerZone;
import forge.game.zone.ZoneType;
import forge.gui.FThreads;
import forge.player.PlayerControllerHuman;
import forge.util.MyRandom;
import forgetable.gateway.forge.AiTips;
import forgetable.gateway.forge.AiTipsProbe;
import forgetable.gateway.server.ForgeAccess;
import forgetable.gateway.server.GatewayServer;
import java.time.Duration;
import java.util.ArrayList;
import java.util.Collections;
import java.util.EnumSet;
import java.util.HashSet;
import java.util.List;
import java.util.Random;
import java.util.Set;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.regex.Pattern;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;

/**
 * Tips (phase 020): Forge's AI is asked in the middle of a real game what it would play for the human.
 * The question must not change the game, and the answer must not depend on cards the human cannot see.
 * The bot follows the tips, so the game also has to go on normally after them.
 */
@ExtendWith(TestSeed.class)
class AiTipsTest {

    private static final Duration SHORT = Duration.ofSeconds(10);
    private static final Duration LIMIT = Duration.ofMillis(Config.tipTimeoutMs());
    private static final Pattern OWN_MAIN_PHASE =
            Pattern.compile("Priority: Bot\\s+Turn: \\d+ \\(Bot\\)\\s+Phase: Main[^\\n]+\\s+Stack: Empty");

    /** What happens at each own main phase prompt while nothing moves. Returns the tip to follow. */
    private interface AtPrompt {
        AiTips.Tip ask(TestClient bot, PlayerControllerHuman human);
    }

    /** Forge's random numbers, counting how many were drawn. */
    private static final class CountingRandom extends Random {
        final AtomicInteger draws = new AtomicInteger();

        CountingRandom(long seed) {
            super(seed);
        }

        @Override
        protected int next(int bits) {
            if (draws != null) { // null while the constructor of Random runs
                draws.incrementAndGet();
            }
            return super.next(bits);
        }
    }

    @Test
    void aTipChangesNothingAndTheGameGoesOn() throws Exception {
        CountingRandom random = new CountingRandom(TestSeed.VALUE);
        Set<AiTips.Kind> kinds = EnumSet.noneOf(AiTips.Kind.class);
        List<Long> millis = new ArrayList<>();
        int[] seen = new int[2]; // last turn, prompts at which an undo was possible

        playWithTips("jund-garruk-planeswalkers.txt", random, 18, (bot, human) -> {
            Player me = human.getPlayer();
            Game game = me.getGame();
            assertTrue(AiTips.mayAsk(human));
            GameMemento before = GameMemento.capture(game);
            String table = describe(game);
            Object prompt = human.getInputQueue().getInput();
            int messages = bot.received.size();
            int draws = random.draws.get();
            long counted = MyRandom.callCount();
            boolean undo = human.canUndoLastAction();

            long start = System.nanoTime();
            AiTips.Tip tip = AiTips.ask(me, LIMIT);
            millis.add((System.nanoTime() - start) / 1_000_000);
            // and a question that runs out of time at once (a land is chosen without looking at the clock)
            AiTips.Kind late = AiTips.ask(me, Duration.ofNanos(1)).kind();
            assertTrue(late == AiTips.Kind.NO_ANSWER || late == AiTips.Kind.LAND, "out of time: " + late);
            kinds.add(late);

            assertEquals(table, describe(game));
            assertEquals(List.of(), before.diff(GameMemento.capture(game)), "left behind in Forge's objects");
            assertSame(prompt, human.getInputQueue().getInput(), "the open prompt");
            assertEquals(messages, bot.received.size(), "nothing was sent to the player");
            assertEquals(draws, random.draws.get(), "Forge's random numbers");
            assertEquals(counted, MyRandom.callCount(), "Forge's count of random numbers");
            assertEquals(undo, human.canUndoLastAction(), "undo");
            kinds.add(tip.kind());
            seen[0] = game.getPhaseHandler().getTurn();
            seen[1] += undo ? 1 : 0;
            return tip;
        });

        Collections.sort(millis);
        System.err.println("TIPS " + millis.size() + ", median " + millis.get(millis.size() / 2) + " ms, longest "
                + millis.get(millis.size() - 1) + " ms");
        assertTrue(
                kinds.containsAll(
                        EnumSet.of(AiTips.Kind.LAND, AiTips.Kind.SPELL, AiTips.Kind.PASS, AiTips.Kind.NO_ANSWER)),
                "kinds of tips: " + kinds);
        assertTrue(seen[0] >= 8, "the game went on only until turn " + seen[0]);
        assertTrue(seen[1] > 0, "a play that followed a tip could never be undone");
    }

    /**
     * Forge's AI can see all cards. Here the cards hidden from the human (the opponent's hand and library, the
     * order of the own library) are exchanged at random: the tip must stay the same. Counter-check: with other
     * cards in the own hand the tips do change, so this test would notice a difference.
     */
    @Test
    void aTipDoesNotDependOnHiddenCards() throws Exception {
        Random random = new Random(TestSeed.VALUE);
        int[] otherHand = new int[1];
        playWithTips("golgari-feaster-demons.txt", new Random(TestSeed.VALUE), 10, (bot, human) -> {
            Player me = human.getPlayer();
            Player opponent = me.getSingleOpponent();
            long seed = random.nextLong();
            AiTips.Tip tip = askAfter(me, seed, () -> {});
            for (int i = 0; i < 2; i++) {
                assertEquals(tip, askAfter(me, seed, () -> exchange(opponent, true, random)), "opponent's cards");
                assertEquals(tip, askAfter(me, seed, () -> exchange(me, false, random)), "order of the library");
            }
            if (!tip.equals(askAfter(me, seed, () -> exchange(me, true, random)))) {
                otherHand[0]++;
            }
            return tip;
        });
        assertTrue(otherHand[0] > 0, "the tips never changed, not even with another hand");
    }

    /** Changes the game, asks with fixed random numbers, and takes the change back. */
    private static AiTips.Tip askAfter(Player me, long seed, Runnable change) {
        GameMemento before = GameMemento.capture(me.getGame());
        try {
            change.run();
            return AiTipsProbe.choose(me, SHORT, seed);
        } finally {
            before.restore();
        }
    }

    /** Shuffles the library, with the hand if wanted (which keeps its size). */
    private static void exchange(Player player, boolean withHand, Random random) {
        PlayerZone hand = player.getZone(ZoneType.Hand);
        PlayerZone library = player.getZone(ZoneType.Library);
        List<Card> cards = new ArrayList<>();
        if (withHand) {
            hand.getCards().forEach(cards::add);
        }
        int handSize = cards.size();
        library.getCards().forEach(cards::add);
        Collections.shuffle(cards, random);
        if (withHand) {
            hand.setCards(new ArrayList<>(cards.subList(0, handSize)));
        }
        library.setCards(new ArrayList<>(cards.subList(handSize, cards.size())));
    }

    /** Zones in order, tapped cards, mana, life, stack and phase as text. */
    private static String describe(Game game) {
        StringBuilder out = new StringBuilder();
        out.append(game.getPhaseHandler().getPhase()).append(" stack ").append(game.getStack());
        for (Player p : game.getPlayers()) {
            out.append("\n").append(p.getName()).append(" life ").append(p.getLife());
            out.append(" mana ").append(p.getManaPool().totalMana());
            for (ZoneType type : ZoneType.values()) {
                if (p.getZone(type) == null) {
                    continue;
                }
                out.append("\n  ").append(type).append(":");
                for (Card c : p.getZone(type).getCards()) {
                    out.append(" ").append(c.getId()).append(c.isTapped() ? "T" : "");
                }
            }
        }
        return out.toString();
    }

    // ------------------------------------------------------------------ the game around it

    /** Against the AI; stops at own main phase prompts with an empty stack, asks, and follows the tip. */
    private static void playWithTips(String deck, Random random, int prompts, AtPrompt question) throws Exception {
        GatewayServer server = GameHarness.startServer(GameHarness.settings(120));
        MyRandom.setRandom(random);
        TestClient bot = TestClient.connect(server.start("127.0.0.1", 0));
        try {
            bot.msg(
                    "type",
                    "createRoom",
                    "playerName",
                    "Bot",
                    "opponent",
                    "ai",
                    "aiDeck",
                    GameHarness.deck("jeskai-mentor-planeswalkers.txt"),
                    "aiLevel",
                    null,
                    "mode",
                    "constructed",
                    "seats",
                    null);
            String token = bot.await("joined", m -> true, SHORT).path("token").asText();
            bot.msg("type", "setDeck", "deck", GameHarness.deck(deck));
            bot.await("deckResult", m -> m.path("ok").asBoolean(), SHORT);
            bot.playCards = true;
            bot.holdAtPrompt = text -> OWN_MAIN_PHASE.matcher(text).find();
            bot.autoPlay = true;
            bot.msg("type", "setReady", "ready", true);

            Set<String> followed = new HashSet<>();
            for (int i = 0; i < prompts; i++) {
                waitForHold(bot);
                FThreads.invokeInEdtAndWait(() -> {}); // everything that belongs to the prompt is shown
                PlayerControllerHuman human = ForgeAccess.human(server, token);
                AiTips.Tip tip = question.ask(bot, human);
                int turn = human.getGame().getPhaseHandler().getTurn();
                // The same card twice in a turn: the bot could not finish the play (e.g. no target), so pass.
                String answer = "{\"type\":\"action\",\"action\":{\"kind\":\"ok\"}}";
                if (tip.card() != null && followed.add(turn + "/" + tip.card().getId())) {
                    answer = "{\"type\":\"action\",\"action\":{\"kind\":\"selectCard\",\"cardId\":"
                            + tip.card().getId() + "}}";
                }
                bot.answerHeld(answer, text -> OWN_MAIN_PHASE.matcher(text).find());
            }
            assertTrue(bot.ofType("error").isEmpty(), bot.ofType("error").toString());
        } finally {
            bot.close();
            server.stop();
        }
    }

    /** The bot acts inside await, so this waits for a message that never comes until the bot holds. */
    private static void waitForHold(TestClient bot) throws Exception {
        Thread player = new Thread(() -> {
            try {
                bot.await("never", m -> false, GameHarness.timeout());
            } catch (InterruptedException e) {
                // expected: the bot holds
            }
        });
        player.setDaemon(true);
        player.setUncaughtExceptionHandler((t, e) -> System.err.println("bot: " + e.getMessage()));
        player.start();
        while (bot.autoPlay && player.isAlive()) {
            Thread.sleep(10);
        }
        assertTrue(!bot.autoPlay, "the game did not reach the next own main phase: " + bot.tail());
        player.interrupt();
        player.join();
        Thread.sleep(100); // the buttons and the selection that follow the prompt
    }
}
