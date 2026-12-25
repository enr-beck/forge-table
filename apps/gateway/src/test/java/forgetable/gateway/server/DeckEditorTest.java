package forgetable.gateway.server;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import forge.StaticData;
import forge.item.PaperCard;
import forge.itemmanager.AdvancedSearchParser;
import forgetable.gateway.Config;
import forgetable.gateway.deck.CardLookup;
import forgetable.gateway.deck.CardSearch;
import forgetable.gateway.deck.DeckCheck;
import forgetable.gateway.deck.DeckFormats;
import forgetable.gateway.forge.ForgeBootstrap;
import forgetable.gateway.protocol.ClientMessage;
import forgetable.gateway.protocol.DraftCard;
import forgetable.gateway.protocol.ServerMessage;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;
import java.util.concurrent.TimeUnit;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;

/**
 * Deck editor (phase 016): card search in Forge's card database, Forge's formats and Forge's
 * legality check, directly and through a Session without a room.
 */
class DeckEditorTest {

    private RoomRegistry registry;

    @BeforeAll
    static void forge() {
        ForgeBootstrap.init(Config.forgeAssetsDir());
    }

    @AfterEach
    void shutdown() {
        if (registry != null) {
            registry.shutdown();
        }
    }

    private static List<String> names(List<DraftCard> cards) {
        return cards.stream().map(DraftCard::name).toList();
    }

    @Test
    void searchFindsByNameAndPutsNameStartsFirst() {
        CardSearch.Result r = CardSearch.search("lightning bolt", "", null, 0, 60, null);
        assertEquals("Lightning Bolt", r.cards().get(0).name(), names(r.cards()).toString());
        DraftCard bolt = r.cards().get(0);
        assertEquals("{R}", bolt.manaCost());
        assertEquals("R", bolt.colors());
        assertTrue(bolt.text().contains("3 damage"), bolt.text());
    }

    @Test
    void searchFindsByTypeLineAndRulesText() {
        assertTrue(names(CardSearch.search("bear", "G", null, 0, 500, null).cards())
                .contains("Grizzly Bears"));
        List<String> flyers =
                names(CardSearch.search("flying", "W", null, 0, 20, null).cards());
        assertEquals(20, flyers.size());
    }

    /** The next cards (protocol 64): from offset on, continuing where the first part ended, without repeats. */
    @Test
    void searchSendsTheNextCardsFromAnOffset() {
        List<String> first =
                names(CardSearch.search("goblin", "R", null, 0, 5, null).cards());
        CardSearch.Result next = CardSearch.search("goblin", "R", null, 5, 5, null);
        List<String> both =
                names(CardSearch.search("goblin", "R", null, 0, 10, null).cards());
        assertEquals(both.subList(5, 10), names(next.cards()));
        assertEquals(both.subList(0, 5), first);
        assertTrue(next.more());
        CardSearch.Result end = CardSearch.search("goblin", "R", null, 100_000, 5, null);
        assertTrue(end.cards().isEmpty());
        assertFalse(end.more());
        // total (protocol 70): all matches, the same for every part, as many as one part with room for all.
        int total = next.total();
        assertEquals(total, end.total());
        assertEquals(
                total,
                CardSearch.search("goblin", "R", null, 0, total + 1, null)
                        .cards()
                        .size());
        assertTrue(total > 10, "goblins: " + total);
    }

    @Test
    void searchHonoursLimitAndColours() {
        CardSearch.Result r = CardSearch.search("goblin", "R", null, 0, 5, null);
        assertEquals(5, r.cards().size());
        assertTrue(r.more());
        for (DraftCard c : r.cards()) {
            assertTrue(c.colors().contains("R"), c.name() + " " + c.colors());
        }
        for (DraftCard c : CardSearch.search("", "C", null, 0, 30, null).cards()) {
            assertEquals("", c.colors(), c.name());
        }
    }

    @Test
    void searchInAFormatLeavesOutCardsForgeDoesNotAllowThere() {
        assertTrue(DeckFormats.names().contains("Modern"), DeckFormats.names().toString());
        assertTrue(DeckFormats.names().contains("Pauper"));
        // Black Lotus is in Forge's database, but not allowed in Modern. Other cards mention it in their text.
        assertEquals(
                "Black Lotus",
                CardSearch.search("black lotus", "", null, 0, 5, null)
                        .cards()
                        .get(0)
                        .name());
        assertFalse(
                names(CardSearch.search("black lotus", "", "Modern", 0, 5, null).cards())
                        .contains("Black Lotus"));
        assertFalse(CardSearch.search("lightning bolt", "", "Modern", 0, 5, null)
                .cards()
                .isEmpty());
    }

    private static List<String> found(String query) {
        return names(CardSearch.search(query, "", null, 0, 100000, null).cards());
    }

    @Test
    void searchUnderstandsForgesShortcuts() {
        List<DraftCard> goblins =
                CardSearch.search("t:goblin mv<=2 -c:r", "", null, 0, 500, null).cards();
        // "Goblin" may also be the type of a card's other face, so not every type line here has it.
        assertTrue(goblins.stream().anyMatch(c -> c.typeLine().contains("Goblin")), goblins.toString());
        for (DraftCard c : goblins) {
            assertTrue(c.manaValue() <= 2 && !c.colors().contains("R"), c.toString());
        }
        for (DraftCard c : CardSearch.search("C=B M:1", "", null, 0, 500, null).cards()) {
            assertEquals("B", c.colors(), c.name());
            assertEquals(1, c.manaValue(), c.name());
        }
        assertEquals(found("mv=1 c=b"), found("m:1 c=b"));
        assertTrue(found("kw:flying t:dragon").contains("Shivan Dragon"));
        assertTrue(found("kw:\"first strike\" c=w").contains("White Knight"));
        assertTrue(found("pow>=10 tou>=10").contains("Emrakul, the Aeons Torn"));
        assertTrue(found("o:\"draw a card\" t:instant").contains("Opt"));
        assertTrue(found("t:planeswalker loy=3").contains("Jace, the Mind Sculptor"));
        assertTrue(found("t:elf or t:goblin").containsAll(List.of("Llanowar Elves", "Goblin Guide")));
        assertTrue(found("(t:elf or t:goblin) -c:g m=1").contains("Goblin Guide"));
        assertFalse(found("(t:elf or t:goblin) -c:g m=1").contains("Llanowar Elves"));
        assertFalse(found("t:elf -(c:g mv:1)").contains("Llanowar Elves"));
        // Shortcuts and plain words together; names that start with the words come first.
        assertEquals("Lightning Bolt", found("lightning bo c:r").get(0));
    }

    /** Forge 2.0.16 compares the lower-case text with its keywords as they are written ("Flying"). */
    @Test
    void forgeStillFindsNoKeywordInTheSearch() {
        PaperCard dragon = StaticData.instance().getCommonCards().getCard("Shivan Dragon");
        assertFalse(
                AdvancedSearchParser.parseAdvancedRulesToken("kw:flying").test(dragon.getRules()),
                "Forge's kw: shortcut works now: remove CardQuery.keyword and its entry in planning/learnings/forge.md");
    }

    /** What the filter buttons of the deck editor write (web client, searchFilters.ts; phase 077). */
    @Test
    void searchUnderstandsTheFilterButtons() {
        assertEquals(
                names(CardSearch.search("goblin", "RC", null, 0, 100000, null).cards()),
                found("(c:r or c:c) \"goblin\""),
                "any of the colours, as the colour filter of the protocol");
        for (DraftCard c :
                CardSearch.search("c<=ur t:instant", "", null, 0, 500, null).cards()) {
            assertTrue(c.colors().matches("U?R?"), c.name() + " " + c.colors());
        }
        assertTrue(found("c:ur c:m").contains("Izzet Charm"));
        for (DraftCard c : CardSearch.search("(mv=1 or mv>=7) (t:creature or t:artifact)", "", null, 0, 500, null)
                .cards()) {
            assertTrue(c.manaValue() == 1 || c.manaValue() >= 7, c.toString());
        }
        assertTrue(found("(r:common or r:uncommon)").contains("Lightning Bolt"));
        for (String keyword : List.of(
                "flying",
                "trample",
                "haste",
                "vigilance",
                "lifelink",
                "deathtouch",
                "first strike",
                "double strike",
                "reach",
                "menace",
                "flash",
                "hexproof",
                "ward",
                "indestructible",
                "defender",
                "prowess")) {
            assertTrue(found("kw:\"" + keyword + "\"").size() > 20, keyword);
        }
        // Many buttons at once are a long text; its end must count too.
        String many = "(c:w or c:u or c:b or c:r or c:g) (mv=0 or mv=2 or mv=4 or mv=6) (t:creature or t:instant"
                + " or t:sorcery or t:artifact or t:enchantment or t:planeswalker) (r:common or r:rare) kw:flying";
        List<String> flyers = found(many);
        assertTrue(flyers.contains("Serra Avenger"), many);
        assertFalse(flyers.contains("Grizzly Bears"), many);
    }

    @Test
    void searchBySetAndRarityLooksAtEveryPrinting() {
        // Both were printed many times; Forge's preferred printing is another set's.
        for (String name : List.of("Llanowar Elves", "Giant Growth")) {
            assertTrue(found("s:lea").contains(name), name);
        }
        for (DraftCard c : CardSearch.search("s:lea", "", null, 0, 500, null).cards()) {
            assertEquals("LEA", c.setCode(), c.name());
        }
        assertTrue(found("r:mythic t:dragon").size() > 5);
        assertFalse(found("r:mythic").contains("Grizzly Bears"));
    }

    @Test
    void searchKeepsResultsWhileAShortcutIsTyped() {
        List<String> elves = found("t:elf");
        assertFalse(elves.isEmpty());
        for (String typed :
                List.of("t:elf or", "t:elf -", "(t:elf", "t:elf (", "t:elf |", "t:elf )", "t:elf and not")) {
            assertEquals(elves, found(typed), typed);
        }
        // Without a shortcut the text stays one phrase, also with "and" and "or" in it.
        assertEquals("Sword of Fire and Ice", found("sword of fire and ice").get(0));
    }

    @Test
    void searchKnowsTheFormatsWithACommander() {
        for (String format : DeckFormats.WITH_COMMANDER) {
            assertFalse(CardSearch.search("", "", format, 0, 5, null).cards().isEmpty(), format);
            assertFalse(
                    names(CardSearch.search("black lotus", "", format, 0, 5, null)
                                    .cards())
                            .contains("Black Lotus"),
                    format);
        }
        assertEquals(
                "Sol Ring",
                CardSearch.search("sol ring", "", "Commander", 0, 5, null)
                        .cards()
                        .get(0)
                        .name());
    }

    @Test
    void checkUsesForgesVerdicts() throws Exception {
        String red = Files.readString(Path.of("../../decks/backup/red-aggro.txt"));
        ServerMessage.DeckCheck casual = DeckCheck.check(1, red, null);
        assertTrue(casual.legal(), casual.toString());
        assertTrue(casual.mainCount() >= 60, casual.toString());

        ServerMessage.DeckCheck short_ = DeckCheck.check(2, "4 Lightning Bolt\n20 Mountain", "Modern");
        assertFalse(short_.legal());
        assertEquals(24, short_.mainCount());
        assertTrue(short_.problems().get(0).contains("60"), short_.problems().toString());

        ServerMessage.DeckCheck copies = DeckCheck.check(3, "5 Lightning Bolt\n55 Mountain", "Modern");
        assertFalse(copies.legal());
        assertTrue(
                String.join(" ", copies.problems()).contains("Lightning Bolt"),
                copies.problems().toString());

        ServerMessage.DeckCheck banned = DeckCheck.check(4, "1 Black Lotus\n59 Mountain", "Modern");
        assertFalse(banned.legal());
        assertTrue(
                String.join(" ", banned.problems()).contains("Black Lotus"),
                banned.problems().toString());

        ServerMessage.DeckCheck fine =
                DeckCheck.check(5, "4 Lightning Bolt\n56 Mountain\nSideboard\n2 Pyroblast", "Legacy");
        assertTrue(fine.legal(), fine.toString());
        assertEquals(2, fine.sideboardCount());

        ServerMessage.DeckCheck typo = DeckCheck.check(6, "4 Lightnig Bolt\n56 Mountain", null);
        assertFalse(typo.legal());
        assertEquals(List.of("Lightnig Bolt"), typo.unknownCards());

        ServerMessage.DeckCheck bad = DeckCheck.check(7, "4 Lightning Bolt\n0 Mountain", null);
        assertFalse(bad.legal());
        assertEquals(1, bad.problems().size());
    }

    @Test
    void legalFormatsAgreeWithTheEditorCheck() {
        String bolts = "4 Lightning Bolt\n56 Mountain\nSideboard\n2 Pyroblast";
        List<String> legal = DeckCheck.legalFormats(bolts);
        // Pyroblast is not in Modern's sets: the sideboard counts as well.
        assertTrue(legal.containsAll(List.of("Pauper", "Legacy", "Vintage")), legal.toString());
        assertFalse(legal.contains("Modern"), legal.toString());
        assertTrue(DeckCheck.legalFormats("4 Lightning Bolt\n56 Mountain").contains("Modern"));
        for (String format : DeckFormats.names()) {
            assertEquals(DeckCheck.check(1, bolts, format).legal(), legal.contains(format), format + " " + legal);
        }
        assertTrue(DeckCheck.legalFormats("1 Black Lotus\n59 Mountain").contains("Vintage"));
        assertFalse(DeckCheck.legalFormats("1 Black Lotus\n59 Mountain").contains("Legacy"));
        assertEquals(List.of(), DeckCheck.legalFormats("4 Lightning Bolt\n20 Mountain"));
        assertEquals(List.of(), DeckCheck.legalFormats("4 Lightnig Bolt\n56 Mountain"));
        assertEquals(List.of(), DeckCheck.legalFormats("4 Lightning Bolt\n0 Mountain"));
    }

    @Test
    void aCommanderDeckIsCheckedOnlyForTheFormatsWithACommander() {
        String krenko = "99 Mountain\nCommander\n1 Krenko, Tin Street Kingpin";
        assertEquals(List.of("Commander", "Brawl"), DeckCheck.legalFormats(krenko));
        for (String format : DeckFormats.names()) {
            assertEquals(
                    format.equals("Commander") || format.equals("Brawl"),
                    DeckCheck.check(1, krenko, format).legal(),
                    format);
        }
        assertEquals(
                List.of("Commander", "Brawl", "Oathbreaker", "Tiny Leaders", "PreDH"),
                DeckFormats.names()
                        .subList(
                                DeckFormats.names().size() - 5,
                                DeckFormats.names().size()));
        assertFalse(DeckCheck.check(1, "60 Mountain", "Commander").legal());
        assertFalse(DeckCheck.check(1, "60 Mountain", "Brawl").legal());

        // Forge's reason names the card outside the commander's colour identity (Oathbreaker and Tiny Leaders find
        // other problems first: no oathbreaker, deck size).
        DeckCheck.Legality wrongColour =
                DeckCheck.legality("98 Mountain\n1 Llanowar Elves\nCommander\n1 Krenko, Tin Street Kingpin");
        assertEquals(List.of(), wrongColour.formats());
        assertEquals(5, wrongColour.formatProblems().size(), wrongColour.toString());
        assertEquals("Commander", wrongColour.formatProblems().get(0).format());
        assertTrue(wrongColour.formatProblems().get(0).problem().contains("Llanowar Elves"), wrongColour.toString());
        assertEquals("R", DeckCheck.legality(krenko).colors());

        // Phase 040: Goblin Guide is fine in Commander but outside Forge's Brawl card pool.
        DeckCheck.Legality goblinGuide =
                DeckCheck.legality("98 Mountain\n1 Goblin Guide\nCommander\n1 Krenko, Tin Street Kingpin");
        assertEquals(List.of("Commander"), goblinGuide.formats());
        assertEquals("Brawl", goblinGuide.formatProblems().get(0).format());
        assertTrue(goblinGuide.formatProblems().get(0).problem().contains("Goblin Guide"), goblinGuide.toString());
    }

    @Test
    void oathbreakerDecksHaveAnOathbreakerAndASignatureSpell() {
        // Phase 043: 58 cards, a planeswalker as oathbreaker, an instant or sorcery as signature spell.
        String chandra = "58 Mountain\nCommander\n1 Chandra, Torch of Defiance\nSignature Spell\n1 Lightning Bolt";
        assertEquals(List.of("Oathbreaker"), DeckCheck.legalFormats(chandra));
        assertTrue(DeckCheck.check(1, chandra, "Oathbreaker").legal());
        assertEquals("R", DeckCheck.legality(chandra).colors());
        // Forge tells the two apart by card type: the signature spell under "Commander" is the same deck.
        String oneSection = "58 Mountain\nCommander\n1 Chandra, Torch of Defiance\n1 Lightning Bolt";
        assertEquals(List.of("Oathbreaker"), DeckCheck.legalFormats(oneSection));
        // A planeswalker is no commander in Commander.
        DeckCheck.Legality legality = DeckCheck.legality(chandra);
        assertEquals("Commander", legality.formatProblems().get(0).format());

        ServerMessage.DeckCheck noSpell =
                DeckCheck.check(1, "59 Mountain\nCommander\n1 Chandra, Torch of Defiance", "Oathbreaker");
        assertFalse(noSpell.legal());
        assertTrue(noSpell.problems().get(0).contains("signature spell"), noSpell.toString());

        // Forge 2.0.16 checks the colour identity of the main deck and sideboard only, not of the signature spell
        // (paper Oathbreaker requires it). Forge's verdict counts; this test notices when a Forge update changes it.
        ServerMessage.DeckCheck blueSpell = DeckCheck.check(
                1,
                "58 Mountain\nCommander\n1 Chandra, Torch of Defiance\nSignature Spell\n1 Counterspell",
                "Oathbreaker");
        assertTrue(blueSpell.legal(), blueSpell.toString());
    }

    @Test
    void tinyLeadersDecksHaveFiftyCardsOfManaValueThreeOrLess() {
        // Phase 043: Krenko, Tin Street Kingpin costs three, so he can lead a Tiny Leaders deck of 49 + 1 cards.
        String krenko = "49 Mountain\nCommander\n1 Krenko, Tin Street Kingpin";
        assertEquals(List.of("Tiny Leaders"), DeckCheck.legalFormats(krenko));
        assertTrue(DeckCheck.check(1, krenko, "Tiny Leaders").legal());

        ServerMessage.DeckCheck dragon = DeckCheck.check(
                1, "48 Mountain\n1 Shivan Dragon\nCommander\n1 Krenko, Tin Street Kingpin", "Tiny Leaders");
        assertFalse(dragon.legal());
        assertTrue(dragon.problems().get(0).contains("Shivan Dragon"), dragon.toString());

        // Krenko, Mob Boss costs four: no Tiny Leader.
        ServerMessage.DeckCheck mobBoss =
                DeckCheck.check(1, "49 Mountain\nCommander\n1 Krenko, Mob Boss", "Tiny Leaders");
        assertFalse(mobBoss.legal());
    }

    @Test
    void legalityNamesForgesReasonsForTheOtherFormats() {
        DeckCheck.Legality lotus = DeckCheck.legality("1 Black Lotus\n59 Mountain");
        assertTrue(lotus.formats().contains("Vintage"), lotus.toString());
        assertEquals(List.of(), lotus.unknownCards());
        assertEquals(List.of(), lotus.problems());
        // Every constructed format is either legal or has Forge's reason, never both. The formats with a commander
        // apply
        // only to decks with a Commander section (phase 039, 040, 043).
        for (String format : DeckFormats.names()) {
            if (DeckFormats.WITH_COMMANDER.contains(format)) {
                assertFalse(lotus.formats().contains(format));
                continue;
            }
            boolean hasProblem =
                    lotus.formatProblems().stream().anyMatch(p -> p.format().equals(format));
            assertTrue(hasProblem != lotus.formats().contains(format), format + " " + lotus);
        }
        String legacy = lotus.formatProblems().stream()
                .filter(p -> p.format().equals("Legacy"))
                .findFirst()
                .orElseThrow()
                .problem();
        assertTrue(legacy.contains("Black Lotus"), legacy);

        DeckCheck.Legality small = DeckCheck.legality("4 Lightning Bolt\n20 Mountain");
        assertEquals(List.of(), small.formats());
        assertEquals(1, small.problems().size(), small.toString());
        assertTrue(small.problems().get(0).contains("60"), small.toString());

        DeckCheck.Legality typo = DeckCheck.legality("4 Lightnig Bolt\n56 Mountain");
        assertEquals(List.of(), typo.formats());
        assertEquals(List.of("Lightnig Bolt"), typo.unknownCards());

        DeckCheck.Legality unreadable = DeckCheck.legality("4 Lightning Bolt\n0 Mountain");
        assertEquals(List.of(), unreadable.formats());
        assertEquals(1, unreadable.problems().size());
    }

    @Test
    void deckColorsComeFromTheMainDeck() {
        assertEquals("R", DeckCheck.legality("4 Lightning Bolt\n56 Mountain").colors());
        // WUBRG order, whatever the order in the list; the sideboard does not count.
        assertEquals(
                "UG",
                DeckCheck.legality("4 Grizzly Bears\n4 Counterspell\n52 Island\nSideboard\n2 Pyroblast")
                        .colors());
        // Lands have no colour; unknown cards and unreadable lists give "".
        assertEquals("", DeckCheck.legality("60 Mountain").colors());
        assertEquals("", DeckCheck.legality("4 Lightnig Bolt").colors());
        assertEquals("", DeckCheck.legality("4 Lightning Bolt\n0 Mountain").colors());
    }

    @Test
    void lookupGivesForgesCardPerNameOnceInTheOrderAsked() {
        List<ServerMessage.FoundCard> found = CardLookup.lookup(
                List.of("Lightning Bolt", "Lightnig Bolt", "Lightning Bolt", " ", "Grizzly Bears"), null);
        assertEquals(
                List.of("Lightning Bolt", "Lightnig Bolt", "Grizzly Bears"),
                found.stream().map(ServerMessage.FoundCard::name).toList());
        assertEquals("{R}", found.get(0).card().manaCost());
        assertNull(found.get(1).card());
        assertEquals("2", found.get(2).card().power());
        assertEquals(List.of(), CardLookup.lookup(null, null));
    }

    @Test
    void sessionAnswersWithoutARoom() throws Exception {
        GatewaySettings settings = GatewaySettings.fromConfig().with(v -> {
            v.allowedOrigins = List.of();
            v.rateLimitPerSecond = 1000;
            v.rateLimitBurst = 1000;
            v.aiDeckPath = Path.of("../../decks/backup/green-stompy.txt")
                    .toAbsolutePath()
                    .normalize();
            v.webDir = Path.of("no-web-dir");
        });
        registry = new RoomRegistry(settings);
        DraftPodTest.FakeBrowser browser = new DraftPodTest.FakeBrowser();
        Session session = new Session(browser, registry, settings);

        session.onMessage(new ClientMessage.GetDeckFormats());
        assertNotNull(browser.last(ServerMessage.DeckFormats.class));

        session.onMessage(new ClientMessage.SearchCards(9, "grizzly", "", "Modern", 0, 0, null, false));
        ServerMessage.CardSearch search = browser.last(ServerMessage.CardSearch.class);
        assertEquals(9, search.searchId());
        assertTrue(names(search.cards()).contains("Grizzly Bears"));

        // A part of the matches: the limit asked for, the offset echoed; more than FT_CARD_SEARCH_LIMIT never.
        session.onMessage(new ClientMessage.SearchCards(11, "", "", null, 3, 4, null, false));
        ServerMessage.CardSearch part = browser.last(ServerMessage.CardSearch.class);
        assertEquals(3, part.offset());
        assertEquals(4, part.cards().size());
        session.onMessage(new ClientMessage.SearchCards(12, "", "", null, 0, 100_000, null, false));
        assertEquals(
                Config.cardSearchLimit(),
                browser.last(ServerMessage.CardSearch.class).cards().size());

        // Phase 079: suggestions for a commander, with the names they are about.
        assertNull(search.suggested());
        ClientMessage.SuggestFor krenko = new ClientMessage.SuggestFor(List.of("Krenko, Mob Boss"), null);
        session.onMessage(new ClientMessage.SearchCards(13, "", "", "Commander", 0, 20, krenko, false));
        // They are answered on another thread; an empty task behind it waits for it.
        registry.suggestionThread().submit(() -> {}).get(30, TimeUnit.SECONDS);
        ServerMessage.CardSearch suggestions = browser.last(ServerMessage.CardSearch.class);
        assertEquals(List.of("Krenko, Mob Boss"), suggestions.suggested().commanders());
        assertTrue(names(suggestions.cards()).contains("Goblin Warchief"));

        // Phase 075: a link is always answered, here without asking any site.
        session.onMessage(new ClientMessage.LoadDeckLink("x".repeat(501)));
        assertNotNull(browser.last(ServerMessage.DeckFromLink.class).problem());

        session.onMessage(new ClientMessage.CheckDeck(4, "1 Lightnig Bolt", null));
        assertEquals(
                List.of("Lightnig Bolt"),
                browser.last(ServerMessage.DeckCheck.class).unknownCards());

        session.onMessage(new ClientMessage.CheckDeckFormats(List.of(
                new ClientMessage.DeckToCheck("a", "4 Lightning Bolt\n56 Mountain"),
                new ClientMessage.DeckToCheck("b", "1 Lightnig Bolt"))));
        List<ServerMessage.LegalFormats> legality =
                browser.last(ServerMessage.DeckLegality.class).decks();
        assertEquals(
                List.of("a", "b"),
                legality.stream().map(ServerMessage.LegalFormats::id).toList());
        assertTrue(legality.get(0).formats().contains("Modern"), legality.toString());
        assertEquals(List.of(), legality.get(1).formats());
        assertEquals("R", legality.get(0).colors());
        assertEquals(List.of("Lightnig Bolt"), legality.get(1).unknownCards());
        assertTrue(legality.get(0).formatProblems().stream()
                .noneMatch(p -> p.format().equals("Modern")));
        assertEquals("", legality.get(1).colors());

        // FT_MAX_DECK_CARDS (1000) holds for both checks: they build Forge's deck from the text too.
        session.onMessage(new ClientMessage.CheckDeck(5, "1000 Mountain", null));
        assertTrue(browser.last(ServerMessage.DeckCheck.class).legal());
        for (String tooLarge : List.of("1001 Mountain", "2000000000 Mountain")) {
            session.onMessage(new ClientMessage.CheckDeck(6, tooLarge, null));
            ServerMessage.DeckCheck refused = browser.last(ServerMessage.DeckCheck.class);
            assertFalse(refused.legal(), tooLarge);
            assertTrue(refused.problems().toString().contains("at most 1000 cards"), refused.toString());
        }
        session.onMessage(new ClientMessage.CheckDeckFormats(List.of(
                new ClientMessage.DeckToCheck("full", "4 Lightning Bolt\n996 Mountain"),
                new ClientMessage.DeckToCheck("over", "4 Lightning Bolt\n997 Mountain"),
                new ClientMessage.DeckToCheck("huge", "4 Lightning Bolt\n2000000000 Mountain"))));
        List<ServerMessage.LegalFormats> sizes =
                browser.last(ServerMessage.DeckLegality.class).decks();
        assertTrue(sizes.get(0).formats().contains("Modern"), sizes.toString());
        for (ServerMessage.LegalFormats refused : sizes.subList(1, 3)) {
            assertEquals(List.of(), refused.formats());
            assertTrue(refused.problems().toString().contains("at most 1000 cards"), refused.toString());
            assertNull(refused.analysis());
            assertEquals("", refused.colors());
        }

        session.onMessage(new ClientMessage.LookupCards(List.of("Mountain", "Lightnig Bolt")));
        List<ServerMessage.FoundCard> found =
                browser.last(ServerMessage.CardLookup.class).cards();
        assertEquals("Mountain", found.get(0).card().name());
        assertNull(found.get(1).card());

        session.onMessage(new ClientMessage.SearchCards(10, "bolt", "", "No Such Format", 0, 0, null, false));
        assertEquals("unknown_format", browser.lastErrorCode());
    }
}
