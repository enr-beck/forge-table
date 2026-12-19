package forgetable.gateway.protocol;

/** One row of a pod's standings (phase 012): matches and games won and lost. Mirrors Standing in messages.ts. */
public record Standing(int seat, int matchWins, int matchLosses, int gameWins, int gameLosses) {
}
