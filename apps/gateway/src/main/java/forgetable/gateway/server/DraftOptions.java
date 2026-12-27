package forgetable.gateway.server;

import forge.card.CardEdition;
import forge.game.GameType;
import forgetable.gateway.draft.Cube;
import forgetable.gateway.draft.DraftSeeds;
import forgetable.gateway.draft.DraftSetList;
import forgetable.gateway.draft.DraftSets;
import forgetable.gateway.draft.DraftThemes;
import forgetable.gateway.draft.ForgeCubes;
import forgetable.gateway.draft.SealedPools;
import forgetable.gateway.protocol.ClientMessage;
import forgetable.gateway.protocol.CubeChoice;
import java.util.ArrayList;
import java.util.List;

/**
 * What the host chooses in the lobby of a draft or sealed event, already checked. Unchangeable: a change makes a new
 * object, so a refused one leaves the old choices as they were.
 *
 * bestOf: games per match, 1 or 3.
 * setMode: how the sets were chosen, DraftSetList.ONE, PER_ROUND, RANDOM (phase 052) or CUBE.
 * theme: what random sets are drawn from (DraftThemes), null = all sets or another set mode.
 * seedTyped: the host typed the seed; false = random, then nobody is told it before the end of the draft.
 */
record DraftOptions(
        Format format,
        int bestOf,
        String setMode,
        DraftSetList sets,
        String theme,
        long seed,
        boolean seedTyped,
        int seatCount) {

    /** draft = booster draft, sealed = six boosters per seat, no picking (phase 012). */
    enum Format {
        DRAFT("draft"),
        SEALED("sealed");

        final String json;

        Format(String json) {
            this.json = json;
        }

        /** null = draft. */
        static Format parse(String json) {
            if (json == null) {
                return DRAFT;
            }
            for (Format f : values()) {
                if (f.json.equals(json)) {
                    return f;
                }
            }
            throw new RoomException("bad_format", "The format is \"draft\" or \"sealed\".");
        }
    }

    /** Games per match between the pod's players unless the host chooses otherwise. */
    private static final int DEFAULT_BEST_OF = 3;

    private static final int MIN_SEATS = 2;
    private static final int MAX_SEATS = 8;

    // The body of a record's constructor without parameter list runs before the fields are set: the place for checks.
    DraftOptions {
        if (seatCount < MIN_SEATS || seatCount > MAX_SEATS) {
            throw new RoomException("bad_seats", "A draft has " + MIN_SEATS + " to " + MAX_SEATS + " seats.");
        }
        if (bestOf != 1 && bestOf != 3) {
            throw new RoomException("bad_best_of", "A match has 1 or 3 games.");
        }
    }

    /** The choices of a new draft; what the message leaves out comes from the gateway's settings. */
    static DraftOptions of(ClientMessage.CreateDraft m, DraftSettings settings) {
        String set = m.setCode() == null || m.setCode().isBlank() ? settings.defaultSet() : m.setCode();
        String mode = parseSetMode(m.setMode());
        if (DraftSetList.CUBE.equals(mode)) {
            throw new RoomException("bad_set", "Choose the cube in the lobby.");
        }
        long seed = parseSeed(m.seed());
        return new DraftOptions(
                Format.parse(m.format()),
                m.bestOf() == null ? DEFAULT_BEST_OF : m.bestOf(),
                mode,
                chooseSets(mode, set, m.setCodes(), seed, null),
                null,
                seed,
                isTyped(m.seed()),
                m.seats() == null ? settings.defaultSeats() : m.seats());
    }

    /** The host's new choices in the lobby. */
    DraftOptions changed(ClientMessage.ConfigureDraft m, DraftSettings settings) {
        String mode = parseSetMode(m.setMode());
        long newSeed = m.keepSeed() ? seed : parseSeed(m.seed());
        String newTheme = DraftSetList.RANDOM.equals(mode) ? checkTheme(m.theme()) : null;
        return new DraftOptions(
                Format.parse(m.format()),
                m.bestOf(),
                mode,
                DraftSetList.CUBE.equals(mode)
                        ? DraftSetList.of(chooseCube(m.cube(), settings.maxCubeCards()))
                        : chooseSets(mode, m.setCode(), m.setCodes(), newSeed, newTheme),
                newTheme,
                newSeed,
                m.keepSeed() ? seedTyped : isTyped(m.seed()),
                m.seats());
    }

    /** The same choices with a new random seed, and with it other random sets. */
    DraftOptions withNewSeed() {
        long newSeed = DraftSeeds.random();
        DraftSetList newSets = DraftSetList.RANDOM.equals(setMode) ? DraftSetList.random(newSeed, theme) : sets;
        return new DraftOptions(format, bestOf, setMode, newSets, theme, newSeed, false, seatCount);
    }

    boolean isSealed() {
        return format == Format.SEALED;
    }

    boolean isCube() {
        return sets.cube() != null;
    }

    /** Forge's limited game type for the pod's matches: sideboarding between games, 40-card decks. */
    GameType gameType() {
        return isSealed() ? GameType.Sealed : GameType.Draft;
    }

    /** Every card is dealt only as often as it is in the cube, so a small cube is enough for fewer seats only. */
    void requireEnoughCards() {
        if (!isCube()) {
            return;
        }
        int enoughFor = sets.cube().seatsFor(isSealed() ? SealedPools.BOOSTERS : DraftSetList.ROUNDS);
        if (seatCount > enoughFor) {
            throw new RoomException(
                    "cube_too_small",
                    "The cube has " + sets.cube().size() + " cards, enough for " + enoughFor + " seats, not "
                            + seatCount + ".");
        }
    }

    // ------------------------------------------------------------------ checks

    /** null = DraftSetList.ONE. */
    private static String parseSetMode(String mode) {
        if (mode == null || DraftSetList.ONE.equals(mode)) {
            return DraftSetList.ONE;
        }
        if (DraftSetList.PER_ROUND.equals(mode) || DraftSetList.RANDOM.equals(mode) || DraftSetList.CUBE.equals(mode)) {
            return mode;
        }
        throw new RoomException("bad_set", "Unknown set choice " + mode + ".");
    }

    /** null = all sets. */
    private static String checkTheme(String id) {
        if (id != null && !DraftThemes.exists(id)) {
            throw new RoomException("bad_set", "Forge has no draft theme " + id + ".");
        }
        return id;
    }

    /** The cube the host chose; null = the one already chosen (e.g. only the number of seats changes). */
    private Cube chooseCube(CubeChoice choice, int maxCards) {
        if (choice == null) {
            if (!isCube()) {
                throw new RoomException("bad_cube", "Choose a cube.");
            }
            return sets.cube();
        }
        if (choice.id() != null) {
            Cube cube = ForgeCubes.find(choice.id());
            if (cube == null) {
                throw new RoomException("bad_cube", "Forge has no cube " + choice.id() + ".");
            }
            return cube;
        }
        try {
            return Cube.fromText(choice.name(), choice.text(), maxCards);
        } catch (Cube.CubeException e) {
            throw new RoomException("bad_cube", e.getMessage());
        }
    }

    /** The sets for a set mode: setCode for "one", setCodes for "perRound", drawn from seed and theme for "random". */
    private static DraftSetList chooseSets(
            String mode, String setCode, List<String> setCodes, long seed, String theme) {
        if (DraftSetList.RANDOM.equals(mode)) {
            return DraftSetList.random(seed, theme);
        }
        if (DraftSetList.PER_ROUND.equals(mode)) {
            if (setCodes == null || setCodes.size() != DraftSetList.ROUNDS) {
                throw new RoomException(
                        "bad_set", "Choose one set for each of the " + DraftSetList.ROUNDS + " pack rounds.");
            }
            List<CardEdition> editions = new ArrayList<>();
            for (String code : setCodes) {
                editions.add(findSet(code));
            }
            return DraftSetList.perRound(editions);
        }
        return DraftSetList.of(findSet(setCode));
    }

    private static CardEdition findSet(String code) {
        CardEdition e = DraftSets.find(code);
        if (e == null) {
            throw new RoomException("bad_set", "Forge has no draftable set " + code + ".");
        }
        return e;
    }

    /** false = the gateway draws a random seed. */
    private static boolean isTyped(String seedText) {
        return seedText != null && !seedText.isBlank();
    }

    private static long parseSeed(String seedText) {
        if (!isTyped(seedText)) {
            return DraftSeeds.random();
        }
        try {
            return DraftSeeds.parse(seedText);
        } catch (IllegalArgumentException e) {
            throw new RoomException("bad_seed", e.getMessage());
        }
    }
}
