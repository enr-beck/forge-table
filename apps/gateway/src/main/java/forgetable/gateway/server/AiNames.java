package forgetable.gateway.server;

import forge.deck.Deck;
import forgetable.gateway.forge.CardColors;
import java.util.List;
import java.util.Map;
import java.util.random.RandomGenerator;

/**
 * Names for AI opponents: a legendary creature or planeswalker in the colours of the AI's deck.
 *
 * The lists hold full card names, so that AiNamesTest can check spelling and colours against Forge's
 * card database. Players see the part before the comma, marked as AI ("Krenko, Mob Boss" = "Krenko (AI)").
 */
final class AiNames {

    /** Colour letters in WUBRG order (as CardColors writes them, "" = colourless) to card names. */
    static final Map<String, List<String>> CARDS = Map.ofEntries(
            Map.entry(
                    "",
                    List.of(
                            "Karn Liberated",
                            "Ugin, the Spirit Dragon",
                            "Kozilek, Butcher of Truth",
                            "Ulamog, the Infinite Gyre",
                            "Emrakul, the Aeons Torn",
                            "Traxos, Scourge of Kroog")),
            // One colour
            Map.entry(
                    "W",
                    List.of(
                            "Elspeth, Knight-Errant",
                            "Gideon Jura",
                            "Heliod, Sun-Crowned",
                            "Thalia, Guardian of Thraben",
                            "Ajani Goldmane",
                            "Avacyn, Angel of Hope",
                            "Odric, Lunarch Marshal",
                            "Serra the Benevolent")),
            Map.entry(
                    "U",
                    List.of(
                            "Jace, the Mind Sculptor",
                            "Teferi, Mage of Zhalfir",
                            "Thassa, God of the Sea",
                            "Talrand, Sky Summoner",
                            "Urza, Lord High Artificer",
                            "Azami, Lady of Scrolls",
                            "Baral, Chief of Compliance",
                            "Tamiyo, the Moon Sage")),
            Map.entry(
                    "B",
                    List.of(
                            "Liliana of the Veil",
                            "Sheoldred, the Apocalypse",
                            "Erebos, God of the Dead",
                            "Sorin Markov",
                            "Yawgmoth, Thran Physician",
                            "Griselbrand",
                            "Ob Nixilis, the Fallen",
                            "Braids, Cabal Minion")),
            Map.entry(
                    "R",
                    List.of(
                            "Chandra, Torch of Defiance",
                            "Krenko, Mob Boss",
                            "Purphoros, God of the Forge",
                            "Koth of the Hammer",
                            "Daretti, Scrap Savant",
                            "Squee, Goblin Nabob",
                            "Ragavan, Nimble Pilferer",
                            "Tibalt, the Fiend-Blooded")),
            Map.entry(
                    "G",
                    List.of(
                            "Garruk Wildspeaker",
                            "Nissa, Who Shakes the World",
                            "Vivien Reid",
                            "Omnath, Locus of Mana",
                            "Azusa, Lost but Seeking",
                            "Ghalta, Primal Hunger",
                            "Nylea, God of the Hunt",
                            "Freyalise, Llanowar's Fury")),
            // Two colours
            Map.entry(
                    "WU",
                    List.of(
                            "Teferi, Hero of Dominaria",
                            "Brago, King Eternal",
                            "Dovin Baan",
                            "Grand Arbiter Augustin IV",
                            "Ephara, God of the Polis")),
            Map.entry(
                    "WB",
                    List.of(
                            "Sorin, Solemn Visitor",
                            "Teysa Karlov",
                            "Athreos, God of Passage",
                            "Kambal, Consul of Allocation",
                            "Kaya, Orzhov Usurper")),
            Map.entry(
                    "WR",
                    List.of(
                            "Aurelia, the Warleader",
                            "Ajani Vengeant",
                            "Iroas, God of Victory",
                            "Nahiri, the Harbinger",
                            "Tajic, Legion's Edge")),
            Map.entry(
                    "WG",
                    List.of(
                            "Trostani, Selesnya's Voice",
                            "Karametra, God of Harvests",
                            "Ajani, Mentor of Heroes",
                            "Selvala, Explorer Returned",
                            "Sigarda, Host of Herons")),
            Map.entry(
                    "UB",
                    List.of(
                            "Lazav, Dimir Mastermind",
                            "Ashiok, Nightmare Weaver",
                            "The Scarab God",
                            "Yuriko, the Tiger's Shadow",
                            "Phenax, God of Deception")),
            Map.entry(
                    "UR",
                    List.of(
                            "Ral Zarek",
                            "Niv-Mizzet, the Firemind",
                            "Keranos, God of Storms",
                            "Saheeli Rai",
                            "Mizzix of the Izmagnus")),
            Map.entry(
                    "UG",
                    List.of(
                            "Kiora, the Crashing Wave",
                            "Momir Vig, Simic Visionary",
                            "Oko, Thief of Crowns",
                            "Kruphix, God of Horizons",
                            "Prime Speaker Zegana")),
            Map.entry(
                    "BR",
                    List.of(
                            "Rakdos, Lord of Riots",
                            "Daretti, Ingenious Iconoclast",
                            "Judith, the Scourge Diva",
                            "Mogis, God of Slaughter",
                            "Olivia Voldaren")),
            Map.entry(
                    "BG",
                    List.of(
                            "Vraska, Relic Seeker",
                            "Meren of Clan Nel Toth",
                            "Pharika, God of Affliction",
                            "Jarad, Golgari Lich Lord",
                            "Garruk, Cursed Huntsman")),
            Map.entry(
                    "RG",
                    List.of(
                            "Domri Rade",
                            "Xenagos, God of Revels",
                            "Wrenn and Six",
                            "Ruric Thar, the Unbowed",
                            "Borborygmos")),
            // Three colours
            Map.entry("WUB", List.of("Zur the Enchanter", "Oloro, Ageless Ascetic", "Raffine, Scheming Seer")),
            Map.entry(
                    "WUR",
                    List.of("Narset, Enlightened Master", "Zedruu the Greathearted", "Shu Yun, the Silent Tempest")),
            Map.entry(
                    "WUG",
                    List.of("Derevi, Empyrial Tactician", "Chulane, Teller of Tales", "Arcades, the Strategist")),
            Map.entry("WBR", List.of("Kaalia of the Vast", "Edgar Markov", "Alesha, Who Smiles at Death")),
            Map.entry("WBG", List.of("Ghave, Guru of Spores", "Karador, Ghost Chieftain", "Doran, the Siege Tower")),
            Map.entry("WRG", List.of("Marath, Will of the Wild", "Gishath, Sun's Avatar", "Jetmir, Nexus of Revels")),
            Map.entry("UBR", List.of("Nicol Bolas, Planeswalker", "Kess, Dissident Mage", "Marchesa, the Black Rose")),
            Map.entry("UBG", List.of("Muldrotha, the Gravetide", "Sidisi, Brood Tyrant", "Tasigur, the Golden Fang")),
            Map.entry("URG", List.of("Riku of Two Reflections", "Maelstrom Wanderer", "Animar, Soul of Elements")),
            Map.entry(
                    "BRG",
                    List.of("Korvold, Fae-Cursed King", "Prossh, Skyraider of Kher", "Ziatora, the Incinerator")),
            // Four and five colours
            Map.entry("WUBR", List.of("Breya, Etherium Shaper")),
            Map.entry("WUBG", List.of("Atraxa, Praetors' Voice")),
            Map.entry("WURG", List.of("Kynaios and Tiro of Meletis", "Omnath, Locus of Creation")),
            Map.entry("WBRG", List.of("Saskia the Unyielding")),
            Map.entry("UBRG", List.of("Yidris, Maelstrom Wielder")),
            Map.entry(
                    "WUBRG",
                    List.of(
                            "Sliver Queen",
                            "Progenitus",
                            "Jodah, Archmage Eternal",
                            "Golos, Tireless Pilgrim",
                            "Kenrith, the Returned King",
                            "Najeela, the Blade-Blossom",
                            "The Ur-Dragon")));

    private AiNames() {}

    /** A random name that fits the deck's colours (as Forge reports them), e.g. "Krenko (AI)". */
    static String forDeck(Deck deck, RandomGenerator random) {
        List<String> cards = CARDS.get(CardColors.ofDeck(deck));
        return shortName(cards.get(random.nextInt(cards.size()))) + " (AI)";
    }

    static String shortName(String cardName) {
        int comma = cardName.indexOf(',');
        return comma < 0 ? cardName : cardName.substring(0, comma);
    }
}
