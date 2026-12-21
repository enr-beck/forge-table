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
        // MEASUREMENT ONLY (phase 062): FT_PROBE_LAZY=true switches Forge's lazy card scripts on.
        boolean lazy = "true".equals(System.getenv("FT_PROBE_LAZY"));
        long t0 = System.nanoTime();
        FModel.initialize(null, prefs -> {
            prefs.setPref(FPref.LOAD_CARD_SCRIPTS_LAZILY, lazy);
            if ("true".equals(System.getenv("FT_PROBE_NOMATRIX"))) {
                prefs.setPref(FPref.DECKGEN_CARDBASED, false);
            }
            return null;
        });
        System.out.printf(
                "FORGE-BOOT lazy=%s %d ms, by %s%n",
                lazy,
                (System.nanoTime() - t0) / 1_000_000,
                Thread.currentThread().getName());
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
