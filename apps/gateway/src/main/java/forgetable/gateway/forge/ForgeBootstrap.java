package forgetable.gateway.forge;

import java.nio.file.Files;
import java.nio.file.Path;

import forge.gui.GuiBase;
import forge.model.FModel;

/**
 * Starts Forge once per JVM: registers the headless GUI and loads card data, editions,
 * preferences and translations from Forge's res/ directory.
 */
public final class ForgeBootstrap {

    private static boolean initialized;

    private ForgeBootstrap() {
    }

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
        FModel.initialize(null, null);
        initialized = true;
    }
}
