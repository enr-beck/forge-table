package forgetable.gateway.draft;

import forge.deck.Deck;
import forge.model.FModel;
import forgetable.gateway.protocol.DraftCube;
import java.util.List;
import java.util.Map;
import java.util.TreeMap;

/** The cubes that come with Forge (forge-gui/res/cube), e.g. the MTGO Vintage Cubes. Read once, when first asked for. */
public final class ForgeCubes {

    private static Map<String, Cube> cached;

    private ForgeCubes() {}

    private static synchronized Map<String, Cube> all() {
        if (cached == null) {
            Map<String, Cube> cubes = new TreeMap<>(String.CASE_INSENSITIVE_ORDER);
            for (Deck deck : FModel.getDecks().getCubes()) {
                Cube cube = Cube.ofForge(deck.getName(), deck.getMain());
                if (cube.seatsFor(DraftSetList.ROUNDS) >= 2) { // the smallest draft
                    cubes.put(deck.getName(), cube);
                }
            }
            cached = cubes;
        }
        return cached;
    }

    /** By name. */
    public static List<DraftCube> list() {
        return all().values().stream().map(Cube::asProtocol).toList();
    }

    /** The cube with this id from {@link #list()}, or null. */
    public static Cube find(String id) {
        return id == null ? null : all().get(id);
    }
}
