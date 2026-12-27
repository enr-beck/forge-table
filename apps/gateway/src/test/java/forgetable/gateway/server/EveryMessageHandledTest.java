package forgetable.gateway.server;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;

import forge.interfaces.IGameController;
import forgetable.gateway.Config;
import forgetable.gateway.forge.ForgeBootstrap;
import forgetable.gateway.protocol.ClientAction;
import forgetable.gateway.protocol.ClientMessage;
import forgetable.gateway.protocol.ServerMessage;
import java.lang.reflect.Array;
import java.lang.reflect.Constructor;
import java.lang.reflect.Proxy;
import java.util.ArrayList;
import java.util.List;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;

/**
 * No type of message or action may be forgotten: the long if-chains that sort them give no compiler error for a missing
 * one. Every type is made with empty values (reflection = looking at classes while the program runs), so most are
 * refused or fail; only "nobody handles this" counts here.
 */
class EveryMessageHandledTest {

    @BeforeAll
    static void forge() {
        ForgeBootstrap.init(Config.forgeAssetsDir());
    }

    @Test
    void everyMessageHasAHandler() throws ReflectiveOperationException {
        RoomRegistry registry = new RoomRegistry(GatewaySettings.fromConfig());
        try {
            List<String> unhandled = new ArrayList<>();
            for (Class<?> type : ClientMessage.class.getPermittedSubclasses()) {
                DraftPodTest.FakeBrowser browser = new DraftPodTest.FakeBrowser();
                Session session = new Session(browser, registry, GatewaySettings.fromConfig());
                try {
                    session.onMessage((ClientMessage) empty(type));
                } catch (RuntimeException e) {
                    continue; // its handler did not like the empty values
                }
                if (browser.got.stream()
                        .anyMatch(m -> m instanceof ServerMessage.ProtocolError e
                                && e.code().equals(Session.UNHANDLED))) {
                    unhandled.add(type.getSimpleName());
                }
            }
            assertEquals(List.of(), unhandled);
        } finally {
            registry.shutdown();
        }
    }

    @Test
    void everyActionHasAHandler() throws ReflectiveOperationException {
        IGameController controller = (IGameController) Proxy.newProxyInstance(
                getClass().getClassLoader(), new Class<?>[] {IGameController.class}, (proxy, method, args) -> null);
        // Without a game: an action that needs one fails in its handler, which is all this test wants to know.
        PlayerActions actions = new PlayerActions(null, null, null, null, null);
        List<String> unhandled = new ArrayList<>();
        for (Class<?> type : ClientAction.class.getPermittedSubclasses()) {
            if (type == ClientAction.Concede.class || type == ClientAction.NextGame.class) {
                continue; // SeatActions does these two itself
            }
            if (!isHandled(actions, controller, (ClientAction) empty(type))) {
                unhandled.add(type.getSimpleName());
            }
        }
        assertEquals(List.of(), unhandled);
        // The check itself works: Concede is not for PlayerActions, so it is reported.
        assertFalse(isHandled(actions, controller, new ClientAction.Concede()));
    }

    private static boolean isHandled(PlayerActions actions, IGameController controller, ClientAction action) {
        try {
            actions.perform(controller, action);
        } catch (IllegalStateException e) {
            return !String.valueOf(e.getMessage()).startsWith("No handler");
        } catch (RuntimeException | InterruptedException e) {
            return true;
        }
        return true;
    }

    /** A record with 0, false and null in its fields. */
    private static Object empty(Class<?> record) throws ReflectiveOperationException {
        Constructor<?> constructor = record.getDeclaredConstructors()[0];
        Class<?>[] types = constructor.getParameterTypes();
        Object[] values = new Object[types.length];
        for (int i = 0; i < types.length; i++) {
            // A new array of a primitive type is filled with its 0 or false.
            values[i] = types[i].isPrimitive() ? Array.get(Array.newInstance(types[i], 1), 0) : null;
        }
        return constructor.newInstance(values);
    }
}
