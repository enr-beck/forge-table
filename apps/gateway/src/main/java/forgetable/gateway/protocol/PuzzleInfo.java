package forgetable.gateway.protocol;

/**
 * One of Forge's puzzles (phase 053), from the [metadata] section of its .pzl file: id = file name without
 * ".pzl"; difficulty and description may be null; goal is Forge's goal text ("Win", "Survive", …); turns = the
 * turn by which the goal must be reached. Mirrors PuzzleInfo in messages.ts.
 */
public record PuzzleInfo(String id, String name, String difficulty, String goal, int turns, String description) {}
