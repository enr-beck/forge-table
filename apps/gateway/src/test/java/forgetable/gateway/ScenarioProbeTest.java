package forgetable.gateway;

import org.junit.jupiter.api.Test;

/** Temporary: prints what follows a click in a scenario. */
class ScenarioProbeTest {
    @Test
    void probe() throws Exception {
        for (String spec : System.getProperty("probe").split(",")) {
            String[] p = spec.split(":");
            try (Scenario s = Scenario.start(p[0])) {
                if (p[1].equals("OK")) s.ok();
                else s.click(s.card(p[1]));
                Thread.sleep(2500);
                StringBuilder out = new StringBuilder();
                synchronized (s.bot.received) {
                    for (var m : s.bot.received.subList(s.bot.received.size() - 8, s.bot.received.size())) {
                        if (!m.path("type").asText().equals("state"))
                            out.append("\n  ").append(m);
                    }
                }
                System.err.println("PROBE " + spec + out);
            }
        }
    }
}
