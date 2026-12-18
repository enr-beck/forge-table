package forgetable.gateway.server;

/** A room operation the client asked for is not possible. Sent back as an "error" message with this code. */
final class RoomException extends RuntimeException {

    private final String code;

    RoomException(String code, String text) {
        super(text);
        this.code = code;
    }

    String code() {
        return code;
    }
}
