package forgetable.gateway.forge;

import forge.gui.GuiBase;
import forge.localinstance.properties.ForgeConstants;
import forge.localinstance.properties.ForgePreferences.FPref;
import forge.model.FModel;
import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.file.Files;
import java.nio.file.Path;

/**
 * Starts Forge once per JVM: registers the headless GUI and loads card data, editions,
 * preferences and translations from Forge's res/ directory.
 */
public final class ForgeBootstrap {

    private static boolean initialized;

    private ForgeBootstrap() {}

    public static synchronized void init(Path forgeGuiDir) {
        if (initialized) {
            return;
        }
        if (!Files.isDirectory(forgeGuiDir.resolve("res"))) {
            throw new IllegalStateException("Forge assets not found: " + forgeGuiDir
                    + "/res is missing. Set FT_FORGE_ASSETS_DIR to vendor/forge/forge-gui.");
        }
        // Must happen before any Forge class reads ForgeConstants (it asks GuiBase for the assets dir).
        GuiBase.setInterface(new HeadlessGuiBase(forgeGuiDir.toFile()));
        createProfileDirs();
        // Forge calls this function with its preferences before it loads anything ("return null": it wants a Function,
        // whose result it ignores). Switched off: the data of Forge's card-based deck generator, which the gateway
        // never uses and which took about 2 s of every start (phase 062).
        FModel.initialize(null, preferences -> {
            preferences.setPref(FPref.DECKGEN_CARDBASED, false);
            return null;
        });
        // Forge only fills Selection.actionable (playable cards, mana sources, auto-tap preview)
        // with these two switched on; both default to false. In memory only, nothing is saved.
        FModel.getPreferences().setPref(FPref.UI_SHOW_ACTIONABLE_HIGHLIGHTS, true);
        FModel.getPreferences().setPref(FPref.UI_SHOW_AUTOTAP_PREVIEW, true);
        initialized = true;
    }

    /**
     * Forge's folders for preferences, decks and caches. Forge creates them itself, but fails if another process
     * (tests in several JVMs, tournament workers) creates the same one at that moment; createDirectories does not
     * mind a folder that is already there.
     */
    private static void createProfileDirs() {
        for (String dir : ForgeConstants.PROFILE_DIRS) {
            try {
                Files.createDirectories(Path.of(dir));
            } catch (IOException e) {
                throw new UncheckedIOException("cannot create Forge's folder " + dir, e);
            }
        }
    }
}
