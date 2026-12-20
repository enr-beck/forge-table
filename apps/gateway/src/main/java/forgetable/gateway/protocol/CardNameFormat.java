package forgetable.gateway.protocol;

import java.util.List;

/**
 * For a choice of card names: the narrowest format this player's own deck is legal in (name) and the indices of
 * the options Forge counts as part of it. A filter for the eye; every option stays allowed.
 */
public record CardNameFormat(String name, List<Integer> inFormat) {}
