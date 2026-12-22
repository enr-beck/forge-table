package forgetable.gateway.forge;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import forge.StaticData;
import forge.model.FModel;
import forgetable.gateway.Config;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;

/** Phase 062: Forge starts without the data of its card-based deck generator, but with every card. */
class ForgeBootstrapTest {

    @BeforeAll
    static void initForge() {
        ForgeBootstrap.init(Config.forgeAssetsDir());
    }

    @Test
    void deckGeneratorDataIsNotLoaded() {
        assertFalse(FModel.isdeckGenMatrixLoaded());
    }

    /** Forge's lazy card scripts would leave this list empty at first, and with it the card search. */
    @Test
    void everyCardIsLoadedAtTheStart() {
        int cards = StaticData.instance().getCommonCards().getUniqueCards().size();
        assertTrue(cards > 30_000, "cards loaded: " + cards);
    }
}
