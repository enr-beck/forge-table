package forgetable.gateway.draft;

import forge.item.PaperCard;
import forgetable.gateway.Config;
import forgetable.gateway.forge.ForgeBootstrap;
import forgetable.gateway.protocol.DraftLog;
import forgetable.gateway.protocol.DraftLogSeat;
import forgetable.gateway.protocol.DraftPick;
import forgetable.gateway.protocol.ProtocolJson;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * Replays a downloaded pick log (phase 010): rebuilds the draft from seed + set + seats, applies the
 * human picks, checks that every pick (also the AI's) comes out the same, and prints each seat's pool
 * as a deck list. Start: mvn -q compile exec:exec@draft-replay -Ddraft.log=path/to/draft-....json
 */
public final class DraftReplayMain {

    private DraftReplayMain() {}

    public static void main(String[] args) throws Exception {
        if (args.length != 1 || args[0].isBlank()) {
            System.err.println("Usage: DraftReplayMain <pick log .json>");
            System.exit(2);
        }
        DraftLog log = readLog(Files.readString(Path.of(args[0])));
        ForgeBootstrap.init(Config.forgeAssetsDir());
        DraftSetList sets = DraftSetList.fromLog(log);
        if (sets == null) {
            System.err.println(
                    "Forge has no draftable set " + (log.setCodes() == null ? log.setCode() : log.setCodes()));
            System.exit(1);
        }
        DraftEngine engine = DraftEngine.replay(sets, log);
        List<DraftPick> replayed = engine.picks();
        int mismatch = -1;
        for (int i = 0; i < Math.max(replayed.size(), log.picks().size()); i++) {
            if (i >= replayed.size()
                    || i >= log.picks().size()
                    || !replayed.get(i).equals(log.picks().get(i))) {
                mismatch = i;
                break;
            }
        }
        System.out.println("Draft " + String.join("/", sets.codes()) + " (" + sets.names() + "), seed " + log.seed()
                + ", " + log.seats().size() + " seats, " + log.picks().size() + " picks");
        if (mismatch < 0 && engine.isFinished()) {
            System.out.println("Replay: identical (packs, AI picks and pools match the log).");
        } else {
            System.out.println("Replay: DIFFERENT from pick " + (mismatch + 1) + " on – log: "
                    + (mismatch < log.picks().size() && mismatch >= 0
                            ? log.picks().get(mismatch)
                            : "-")
                    + ", replay: " + (mismatch < replayed.size() && mismatch >= 0 ? replayed.get(mismatch) : "-")
                    + ". Was the log made with another Forge version?");
        }
        for (DraftLogSeat seat : log.seats()) {
            System.out.println();
            System.out.println("# Seat " + (seat.seat() + 1) + ": " + seat.name() + " (" + seat.kind() + ")");
            Map<String, Integer> counts = new LinkedHashMap<>();
            for (PaperCard c : engine.pool(seat.seat())) {
                counts.merge(c.getName(), 1, Integer::sum);
            }
            counts.forEach((name, n) -> System.out.println(n + " " + name));
        }
        System.exit(mismatch < 0 && engine.isFinished() ? 0 : 1);
    }

    /**
     * Reads a pick log file. Logs written before phase 052 have no "setCodes", older ones no "cube"; the
     * protocol mapper refuses missing fields, so they are added as null (= the same set in every round) before reading.
     */
    static DraftLog readLog(String json) throws java.io.IOException {
        com.fasterxml.jackson.databind.node.ObjectNode tree = (com.fasterxml.jackson.databind.node.ObjectNode)
                ProtocolJson.mapper().readTree(json);
        if (!tree.has("setCodes")) {
            tree.putNull("setCodes");
        }
        if (!tree.has("cube")) {
            tree.putNull("cube");
        }
        return ProtocolJson.mapper().treeToValue(tree, DraftLog.class);
    }
}
