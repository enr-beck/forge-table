package forgetable.gateway.forge;

import forge.gamemodes.match.HostedMatch;
import forge.gui.download.GuiDownloadService;
import forge.gui.interfaces.IGuiBase;
import forge.gui.interfaces.IGuiGame;
import forge.item.PaperCard;
import forge.localinstance.skin.FSkinProp;
import forge.localinstance.skin.ISkinImage;
import forge.sound.IAudioClip;
import forge.sound.IAudioMusic;
import forge.util.FSerializableFunction;
import forge.util.ImageFetcher;
import java.io.File;
import java.util.ArrayList;
import java.util.Collection;
import java.util.List;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.function.Consumer;
import org.jupnp.UpnpServiceConfiguration;

/**
 * Minimal, window-less implementation of Forge's application-level GUI interface.
 * Forge needs one of these before it can load card data. Modelled on the HeadlessGui
 * in vendor/forge/forge-gui/tools/java/ForgeMatrixWriter.java (GPL-3.0).
 *
 * Everything visual returns null/no-op; dialogs return their default answer.
 * Per-player game interaction goes through IGuiGame, not through this class.
 *
 * Forge expects a separate "GUI thread" (Swing's event dispatch thread on desktop): for example,
 * the game thread asserts it is NOT the GUI thread before it waits for a human's input. So we run
 * one dedicated daemon thread as GUI thread, with the same semantics as forge.GuiDesktop.
 */
public final class HeadlessGuiBase implements IGuiBase {

    private final String assetsDir;
    private volatile Thread guiThread;
    private final ExecutorService gui = Executors.newSingleThreadExecutor(r -> {
        Thread t = new Thread(r, "forge-headless-gui");
        t.setDaemon(true);
        guiThread = t;
        return t;
    });

    public HeadlessGuiBase(File forgeGuiDir) {
        this.assetsDir = forgeGuiDir.getAbsolutePath() + File.separator;
    }

    @Override
    public boolean isRunningOnDesktop() {
        return true;
    }

    @Override
    public boolean isLibgdxPort() {
        return false;
    }

    @Override
    public String getCurrentVersion() {
        return "forge-table";
    }

    @Override
    public String getUserAgent() {
        return "forge-table-gateway";
    }
    /** Like desktop: run right here, on the calling thread. */
    @Override
    public void invokeInEdtNow(Runnable runnable) {
        runnable.run();
    }

    @Override
    public void invokeInEdtLater(Runnable runnable) {
        gui.execute(runnable);
    }

    @Override
    public void invokeInEdtAndWait(Runnable proc) {
        if (isGuiThread()) {
            proc.run();
            return;
        }
        try {
            gui.submit(proc).get();
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new IllegalStateException(e);
        } catch (ExecutionException e) {
            throw new IllegalStateException(e.getCause());
        }
    }

    @Override
    public void runBackgroundTask(String message, Runnable task) {
        task.run();
    }

    @Override
    public boolean isGuiThread() {
        return Thread.currentThread() == guiThread;
    }

    @Override
    public String getAssetsDir() {
        return assetsDir;
    }

    @Override
    public ImageFetcher getImageFetcher() {
        return null;
    }

    @Override
    public ISkinImage getSkinIcon(FSkinProp skinProp) {
        return null;
    }

    @Override
    public ISkinImage getUnskinnedIcon(String path) {
        return null;
    }

    @Override
    public ISkinImage getCardArt(PaperCard card, boolean backFace) {
        return null;
    }

    @Override
    public ISkinImage createLayeredImage(PaperCard card, FSkinProp background, String overlayFilename, float opacity) {
        return null;
    }

    @Override
    public void clearImageCache() {}

    @Override
    public String encodeSymbols(String str, boolean formatReminderText) {
        return str;
    }

    @Override
    public int getAvatarCount() {
        return 0;
    }

    @Override
    public int getSleevesCount() {
        return 0;
    }

    @Override
    public float getScreenScale() {
        return 1.0f;
    }

    @Override
    public void preventSystemSleep(boolean preventSleep) {}

    @Override
    public void download(GuiDownloadService service, Consumer<Boolean> callback) {
        callback.accept(false);
    }

    @Override
    public void copyToClipboard(String text) {}

    @Override
    public void browseToUrl(String url) {}

    @Override
    public void showCardList(String title, String message, List<PaperCard> list) {}

    @Override
    public boolean showBoxedProduct(String title, String message, List<PaperCard> list) {
        return false;
    }

    /**
     * How many crash reports Forge has made in this JVM (its BugReporter ends in showBugReportDialog). Forge
     * catches many exceptions itself and only reports them, so a broken game can look fine from outside; the
     * fuzz test (phase 037) counts reports per game. AtomicInteger = a counter several threads may raise safely.
     */
    private static final AtomicInteger bugReports = new AtomicInteger();

    public static int bugReportCount() {
        return bugReports.get();
    }

    @Override
    public void showBugReportDialog(String title, String text, boolean showExitAppBtn) {
        bugReports.incrementAndGet();
        System.err.println(title + ": " + text);
    }

    @Override
    public void showImageDialog(ISkinImage image, String message, String title) {}

    @Override
    public int showOptionDialog(String message, String title, FSkinProp icon, List<String> options, int defaultOption) {
        return defaultOption;
    }

    @Override
    public String showInputDialog(
            String message,
            String title,
            FSkinProp icon,
            String initialInput,
            List<String> inputOptions,
            boolean isNumeric) {
        return initialInput;
    }

    @Override
    public String showFileDialog(String title, String defaultDir) {
        return defaultDir;
    }

    @Override
    public File getSaveFile(File defaultFile) {
        return defaultFile;
    }

    @Override
    public <T> List<T> order(
            String title,
            String top,
            int remainingObjectsMin,
            int remainingObjectsMax,
            List<T> sourceChoices,
            List<T> destChoices) {
        return destChoices;
    }

    @Override
    public <T> List<T> getChoices(
            String message,
            int min,
            int max,
            Collection<T> choices,
            Collection<T> selected,
            FSerializableFunction<T, String> display) {
        return selected == null ? new ArrayList<>() : new ArrayList<>(selected);
    }

    @Override
    public PaperCard chooseCard(String title, String message, List<PaperCard> list) {
        return list.isEmpty() ? null : list.get(0);
    }

    @Override
    public boolean isSupportedAudioFormat(File file) {
        return false;
    }

    @Override
    public IAudioClip createAudioClip(String filename) {
        return null;
    }

    @Override
    public IAudioMusic createAudioMusic(String filename) {
        return null;
    }

    @Override
    public void startAltSoundSystem(String filename, boolean isSynchronized) {}

    @Override
    public void showSpellShop() {}

    @Override
    public void showBazaar() {}

    @Override
    public IGuiGame getNewGuiGame() {
        return null;
    }

    @Override
    public HostedMatch hostMatch() {
        return null;
    }

    @Override
    public UpnpServiceConfiguration getUpnpPlatformService() {
        return null;
    }

    @Override
    public boolean hasNetGame() {
        return false;
    }
}
