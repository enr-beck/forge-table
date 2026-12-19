package forgetable.gateway.images;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.concurrent.atomic.AtomicInteger;
import org.junit.jupiter.api.Test;

class ImageRegistryTest {

    private static final String BEARS = "c:Grizzly Bears|M10|1";
    private static final String BEARS_URL = "https://api.scryfall.com/cards/m10/189/en?format=image&version=normal";

    @Test
    void handsOutStableIdsOnlyForResolvableKeys() {
        AtomicInteger calls = new AtomicInteger();
        ImageRegistry registry = new ImageRegistry(key -> {
            calls.incrementAndGet();
            return key.equals(BEARS) ? BEARS_URL : null;
        });

        String id = registry.idFor(BEARS);
        assertTrue(ImageRegistry.isValidId(id), id);
        assertEquals(id, registry.idFor(BEARS), "same key, same id");
        assertEquals(id, ImageRegistry.idOf(BEARS), "id does not depend on the registry (stable across restarts)");
        assertEquals(BEARS_URL, registry.urlFor(id));

        assertNull(registry.idFor("c:Unknown|XXX|1"));
        assertNull(registry.idFor("c:Unknown|XXX|1"));
        assertNull(registry.idFor(null));
        assertNull(registry.idFor(""));
        assertEquals(2, calls.get(), "each key is resolved once, also when there is no image");
    }

    @Test
    void registersTheStandardArtAlongside() {
        String promo = "c:Grizzly Bears|PRM|1";
        ImageRegistry registry = new ImageRegistry(key -> "https://example.org/" + key, key -> BEARS);

        String id = registry.idFor(promo);
        String standard = registry.standardIdFor(id);
        assertEquals(ImageRegistry.idOf(BEARS), standard);
        assertEquals("https://example.org/" + BEARS, registry.urlFor(standard), "the standard art may be fetched");
        assertEquals(standard, registry.standardIdFor(standard), "a regular printing is its own standard art");
        assertNull(registry.standardIdFor(ImageRegistry.idOf("c:Other|M10|1")), "never handed out");
        assertNull(registry.standardIdFor("../x"));
    }

    @Test
    void noStandardArtMeansTheCardItself() {
        ImageRegistry registry = new ImageRegistry(key -> BEARS_URL, key -> {
            throw new IllegalStateException("odd card data");
        });
        String id = registry.idFor(BEARS);
        assertEquals(id, registry.standardIdFor(id));
    }

    @Test
    void resolverExceptionMeansNoImage() {
        ImageRegistry registry = new ImageRegistry(key -> {
            throw new IllegalStateException("odd card data");
        });
        assertNull(registry.idFor(BEARS));
    }

    @Test
    void rejectsIdsItDidNotHandOut() {
        ImageRegistry registry = new ImageRegistry(key -> BEARS_URL);
        registry.idFor(BEARS);
        assertNull(registry.urlFor(ImageRegistry.idOf("c:Other|M10|1")), "valid format, but never handed out");
        for (String bad : new String[] {
            null,
            "",
            "../../etc/passwd",
            "..%2F..%2Fsecret",
            "ABCDEF0123456789ABCDEF0123456789",
            "0123456789abcdef0123456789abcde",
            "0123456789abcdef0123456789abcdef0",
            "0123456789abcdef0123456789abcdeg",
            "https://example.org/x.jpg",
            "0123456789abcdef/123456789abcdef"
        }) {
            assertFalse(ImageRegistry.isValidId(bad), String.valueOf(bad));
            assertNull(registry.urlFor(bad), String.valueOf(bad));
        }
    }
}
