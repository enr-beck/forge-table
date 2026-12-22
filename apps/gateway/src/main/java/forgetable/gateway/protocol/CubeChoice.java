package forgetable.gateway.protocol;

/**
 * The cube the host chose for a draft: one of Forge's (id from draftSets.cubes, name and text null) or an own list
 * (id null, name and a text list as for a deck). Mirrors CubeChoice in messages.ts.
 */
public record CubeChoice(String id, String name, String text) {}
