package forgetable.gateway.protocol;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.nio.file.Files;
import java.nio.file.Path;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import org.junit.jupiter.api.Test;

/**
 * Contract test between packages/protocol (TypeScript) and this Java package.
 * Phase 001: only the protocol version. Phase 003 extends this to every message type.
 */
class ProtocolContractTest {

    @Test
    void protocolVersionMatchesTypeScript() throws Exception {
        Path ts = Path.of("../../packages/protocol/src/version.ts");
        assertTrue(Files.exists(ts), "missing " + ts.toAbsolutePath());
        Matcher m = Pattern.compile("PROTOCOL_VERSION\\s*=\\s*(\\d+)").matcher(Files.readString(ts));
        assertTrue(m.find(), "PROTOCOL_VERSION not found in version.ts");
        assertEquals(ProtocolVersion.VALUE, Integer.parseInt(m.group(1)));
    }
}
