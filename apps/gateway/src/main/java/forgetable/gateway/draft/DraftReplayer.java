package forgetable.gateway.draft;

import forge.item.PaperCard;
import forgetable.gateway.images.ImageRegistry;
import forgetable.gateway.protocol.DraftCard;
import forgetable.gateway.protocol.DraftLog;
import forgetable.gateway.protocol.DraftLogSeat;
import forgetable.gateway.protocol.DraftPick;
import forgetable.gateway.protocol.DraftReplay;
import forgetable.gateway.protocol.DraftReplaySeatPack;
import forgetable.gateway.protocol.DraftReplayStep;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * Replays a pick log with Forge and records every seat's pack at every step (phase 015), for the
 * browser to page through. Only bookkeeping: packs, passing and AI picks come from Forge through
 * {@link DraftEngine#replay}; the picks come from the log.
 */
public final class DraftReplayer {

    private DraftReplayer() {}

    /** One step as Forge started it. */
    private record Step(int step, int round, int pick, List<List<PaperCard>> packs) {}

    /**
     * Replays the log. images null = card images switched off.
     *
     * @throws DraftEngine.PickException if a human pick of the log does not fit the replayed draft
     */
    public static DraftReplay replay(DraftSetList sets, DraftLog log, ImageRegistry images) {
        List<Step> steps = new ArrayList<>();
        DraftEngine engine = DraftEngine.replay(
                sets, log, (step, round, pick, packs) -> steps.add(new Step(step, round, pick, packs)));

        // Every distinct card once; packs refer to it by index.
        Map<DraftCard, Integer> cardIndex = new LinkedHashMap<>();
        List<DraftReplayStep> outSteps = new ArrayList<>();
        List<DraftPick> picks = engine.picks();
        for (Step s : steps) {
            List<DraftReplaySeatPack> packs = new ArrayList<>();
            for (int seat = 0; seat < s.packs().size(); seat++) {
                List<PaperCard> pack = s.packs().get(seat);
                List<Integer> cards = new ArrayList<>(pack.size());
                for (PaperCard c : pack) {
                    cards.add(cardIndex.computeIfAbsent(
                            DraftCards.of(c, images, sets.cube() != null), k -> cardIndex.size()));
                }
                packs.add(new DraftReplaySeatPack(seat, cards, pickedPositions(picks, s.step(), seat, pack.size())));
            }
            outSteps.add(new DraftReplayStep(s.step(), s.round(), s.pick(), packs));
        }
        return new DraftReplay(
                sets.firstCode(),
                sets.firstName(),
                log.seed(),
                log.seats(),
                List.copyOf(cardIndex.keySet()),
                outSteps,
                picks,
                firstDifference(log.picks(), picks),
                sets.asProtocol());
    }

    /**
     * Positions in the step's starting pack that the seat took. A pick's index counts in the pack as it
     * was at that pick; after an extra pick in the same step the pack is shorter, so the indices are
     * mapped back by removing the picked positions one by one.
     */
    static List<Integer> pickedPositions(List<DraftPick> picks, int step, int seat, int packSize) {
        List<Integer> remaining = new ArrayList<>(packSize);
        for (int i = 0; i < packSize; i++) {
            remaining.add(i);
        }
        List<Integer> picked = new ArrayList<>();
        for (DraftPick p : picks) {
            if (p.step() == step && p.seat() == seat && p.index() >= 0 && p.index() < remaining.size()) {
                picked.add(remaining.remove(p.index()));
            }
        }
        return picked;
    }

    /** Index of the first pick that differs between log and replay, null if they are the same. */
    static Integer firstDifference(List<DraftPick> logged, List<DraftPick> replayed) {
        int n = Math.max(logged.size(), replayed.size());
        for (int i = 0; i < n; i++) {
            if (i >= logged.size() || i >= replayed.size() || !logged.get(i).equals(replayed.get(i))) {
                return i;
            }
        }
        return null;
    }

    /** Checks the parts of a log that Forge does not check itself; returns an error text or null. */
    public static String problem(DraftLog log) {
        if (log == null || log.format() != DraftLog.FORMAT) {
            return "Unknown pick log format.";
        }
        if (log.setCodes() != null && log.setCodes().size() != DraftSetList.ROUNDS) {
            return "A pick log names " + DraftSetList.ROUNDS + " sets, one per pack round.";
        }
        if (log.setCode() == null || log.seed() == null || log.seats() == null || log.picks() == null) {
            return "The pick log is incomplete.";
        }
        if (!log.seed().matches("[0-9A-Fa-f]{1,16}")) {
            return "The seed must be 1 to 16 hex digits.";
        }
        int n = log.seats().size();
        if (n < 2 || n > 8) {
            return "A draft has 2 to 8 seats.";
        }
        for (int i = 0; i < n; i++) {
            DraftLogSeat s = log.seats().get(i);
            if (s == null || s.seat() != i || !("human".equals(s.kind()) || "ai".equals(s.kind()))) {
                return "Seat " + (i + 1) + " of the pick log is not valid.";
            }
        }
        if (log.cube() != null) {
            List<String> cards = log.cube().cards();
            if (cards == null || cards.contains(null) || cards.size() != n * DraftSetList.ROUNDS * Cube.PACK) {
                return "The cube of the pick log is not valid.";
            }
        }
        for (DraftPick p : log.picks()) {
            if (p == null || p.seat() < 0 || p.seat() >= n) {
                return "A pick names a seat the draft does not have.";
            }
        }
        return null;
    }
}
