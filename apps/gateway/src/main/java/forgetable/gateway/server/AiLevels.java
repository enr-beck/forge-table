package forgetable.gateway.server;

/**
 * How strong the AI opponent plays. Forge has the levels as profiles (files in forge-gui/res/ai); this
 * class only translates our names. Higher levels let the AI try out more plays before it decides, so
 * it also thinks longer.
 */
final class AiLevels {

    /** Forge takes the profile from its own preferences ("Default" unless somebody changed it). */
    static final String FORGE_DEFAULT = "";

    private AiLevels() {}

    /** Forge's profile for a level of the protocol; null = not chosen. */
    static String profileOf(String level) {
        if (level == null) {
            return FORGE_DEFAULT;
        }
        return switch (level) {
            case "normal" -> "Default";
            case "hard" -> "Hard";
            case "hardest" -> "Hardest";
            default -> throw new RoomException("bad_message", "aiLevel must be \"normal\", \"hard\" or \"hardest\".");
        };
    }
}
