package forgetable.gateway.protocol;

import java.util.List;

/**
 * A cube as everyone in the lobby sees it. id = Forge's cube, null for an own list; cards = how many cards can be
 * dealt; draftSeats and sealedSeats = how many seats they are enough for (at most 8); leftOut = names of listed cards
 * that are not dealt because they ask questions during the draft. Mirrors DraftCube in messages.ts.
 */
public record DraftCube(String id, String name, int cards, int draftSeats, int sealedSeats, List<String> leftOut) {}
