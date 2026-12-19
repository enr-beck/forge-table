package forgetable.gateway.protocol;

/**
 * Java side of the wire protocol. Must equal PROTOCOL_VERSION in
 * packages/protocol/src/version.ts (checked by ProtocolContractTest).
 */
public final class ProtocolVersion {

    public static final int VALUE = 13;

    private ProtocolVersion() {
    }
}
