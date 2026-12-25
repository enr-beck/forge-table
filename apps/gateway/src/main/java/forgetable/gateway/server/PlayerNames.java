package forgetable.gateway.server;

import java.util.function.Predicate;

/** The names people type when they join a room or a draft: tidied, and different for everybody there. */
final class PlayerNames {

    private static final int MAX_LENGTH = 30;

    private PlayerNames() {}

    /** The tidied name, with a number behind it ("Alex 2") as long as somebody has it already. */
    static String unique(String requested, Predicate<String> taken) {
        String base = clean(requested);
        String name = base;
        int n = 2;
        while (taken.test(name)) {
            name = base + " " + n++;
        }
        return name;
    }

    /** Without spaces around it and not too long; "Player" for an empty name. */
    static String clean(String name) {
        String n = name == null ? "" : name.strip();
        if (n.isEmpty()) {
            return "Player";
        }
        return n.length() > MAX_LENGTH ? n.substring(0, MAX_LENGTH) : n;
    }
}
