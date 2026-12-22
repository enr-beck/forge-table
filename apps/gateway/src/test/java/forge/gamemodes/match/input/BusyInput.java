package forge.gamemodes.match.input;

/**
 * Whether Forge still works on the last click on this input, e.g. a payment that runs on a thread of its own. Lives in
 * Forge's package because {@code InputBase.isBusy} is protected (like PaymentInfo in the gateway itself).
 */
public final class BusyInput {

    private BusyInput() {}

    public static boolean isBusy(Input input) {
        return input instanceof InputBase base && base.isBusy();
    }
}
