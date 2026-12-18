package forgetable.gateway;

import java.io.IOException;
import java.io.InputStream;
import java.util.Properties;

/**
 * The gateway's version from pom.xml. Maven copies src/main/resources-filtered/forge-table-version.properties
 * into the build and replaces ${project.version} in it ("resource filtering"), so the version lives only in pom.xml.
 */
public final class GatewayVersion {

    private GatewayVersion() {
    }

    /** e.g. "0.1.0"; "dev" if the file is missing (e.g. classes compiled outside Maven). */
    public static String value() {
        try (InputStream in = GatewayVersion.class.getResourceAsStream("/forge-table-version.properties")) {
            if (in == null) {
                return "dev";
            }
            Properties p = new Properties();
            p.load(in);
            String v = p.getProperty("version", "dev").trim();
            return v.isEmpty() || v.startsWith("$") ? "dev" : v;
        } catch (IOException e) {
            return "dev";
        }
    }
}
