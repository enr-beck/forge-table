package forgetable.gateway.forge;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTimeoutPreemptively;
import static org.junit.jupiter.api.Assertions.assertTrue;

import forge.gamemodes.net.ProtocolMethod;
import forge.gamemodes.net.event.GuiGameEvent;
import forgetable.gateway.protocol.ServerMessage;
import java.time.Duration;
import java.util.List;
import java.util.concurrent.CopyOnWriteArrayList;
import org.junit.jupiter.api.Test;

/** A seat closes while Forge asks its player something: the question must not wait for an answer nobody can give. */
class QuestionAtCloseTest {

    private final List<ServerMessage> sent = new CopyOnWriteArrayList<>();
    private final JsonGuiRemote remote = new JsonGuiRemote(sent::add, Duration.ofSeconds(60));

    @Test
    void aQuestionDuringTheCloseGetsItsFallback() {
        remote.attach(null, "");
        // The worst moment: the seat closes when the question is made, but not yet among the open ones that close()
        // answers.
        remote.beforePending = remote::close;
        Object answer = assertTimeoutPreemptively(Duration.ofSeconds(10), () -> remote.sendAndWait(question()));
        assertEquals(true, answer, "Forge's default answer");
        assertTrue(sent.isEmpty(), "nobody is there to read it: " + sent);
        assertEquals(1, remote.finishedRequests());
    }

    @Test
    void aQuestionAfterTheCloseGetsItsFallback() {
        remote.attach(null, "");
        remote.close();
        Object answer = assertTimeoutPreemptively(Duration.ofSeconds(10), () -> remote.sendAndWait(question()));
        assertEquals(true, answer);
        assertTrue(sent.isEmpty(), sent.toString());
    }

    private static GuiGameEvent question() {
        return new GuiGameEvent(ProtocolMethod.showConfirmDialog, "Mana will be lost", "Title", "OK", "Cancel", true);
    }
}
