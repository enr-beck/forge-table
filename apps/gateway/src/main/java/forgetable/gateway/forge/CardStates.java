package forgetable.gateway.forge;

import com.google.common.collect.Multiset;
import forge.card.CardStateName;
import forge.card.ColorSet;
import forge.game.card.CardView;
import forge.game.card.CardView.CardStateView;
import forge.game.card.CounterType;
import forge.game.keyword.Keyword;
import forge.game.keyword.KeywordCollectionView;
import forge.game.keyword.KeywordView;
import forge.game.player.PlayerView;
import forge.game.zone.ZoneType;
import forge.gamemodes.match.AbstractGuiGame;
import forgetable.gateway.images.ImageRegistry;
import forgetable.gateway.protocol.CardFace;
import forgetable.gateway.protocol.CardState;
import forgetable.gateway.protocol.KeywordState;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;

/**
 * One card, or one face of it, as the protocol's record for ONE player. Whether its details may be sent is asked of
 * CardVisibility. For hidden cards only public facts go out, and never the real face of a face-down card or its image
 * (phase 009), unless Forge lets this player look at it.
 */
final class CardStates {

    private final AbstractGuiGame gui;
    private final CardVisibility visibility;
    /** Null = card images switched off (FT_IMAGES_ENABLED=false): every imageKey is null. */
    private final ImageRegistry images;
    /**
     * Player id -> colours (Forge's bit mask) of that player's cards this player has seen during the game.
     * The other players' deck colours are hidden information, so only these are sent.
     * ConcurrentHashMap: snapshots are made on Forge's threads and, after a reconnect, on the connection's.
     */
    private final Map<Integer, Integer> seenColors = new ConcurrentHashMap<>();

    CardStates(AbstractGuiGame gui, CardVisibility visibility, ImageRegistry images) {
        this.gui = gui;
        this.visibility = visibility;
        this.images = images;
    }

    /** The colours of that player's cards this player has seen so far, as letters. */
    String seenColors(PlayerView p) {
        return CardColors.letters(ColorSet.fromMask(seenColors.getOrDefault(p.getId(), 0)));
    }

    /** Remembers the colours of a card this player may see, for its owner. */
    void noteColors(CardView c) {
        if (c != null && c.getOwner() != null && visibility.mayView(c)) {
            seenColors.merge(c.getOwner().getId(), CardColors.shownBy(c), (a, b) -> a | b);
        }
    }

    CardState card(CardView c) {
        String zone = zoneName(c.getZone());
        Integer owner = ViewProjector.id(c.getOwner());
        Integer controller = ViewProjector.id(c.getController());
        if (!visibility.mayView(c)) {
            return CardState.hidden(visibility.cardId(c), zone, owner, controller, c.isTapped(), c.isFaceDown());
        }
        noteColors(c);
        CardStateView s = c.getCurrentState();
        boolean creature = s.getType() != null && s.getType().isCreature();
        // Forge fills Loyalty with "0" for every permanent on the battlefield; only planeswalkers have one.
        boolean planeswalker = s.getType() != null && s.getType().isPlaneswalker();
        return new CardState(
                visibility.cardId(c),
                false,
                zone,
                owner,
                controller,
                s.getName(),
                s.getManaCost() == null ? null : s.getManaCost().toString(),
                s.getType() == null ? null : s.getType().toString(),
                text(c, s),
                creature ? s.getPower() : null,
                creature ? s.getToughness() : null,
                planeswalker ? s.getLoyalty() : null,
                // A face-down card's set would hint at the card below (phase 050), like its image; the owner does not
                // need it either.
                c.isFaceDown() ? null : s.getSetCode(),
                imageKey(c),
                c.isTapped(),
                c.isFaceDown(),
                c.isSick(),
                c.isToken(),
                c.getDamage(),
                c.getAttachedTo() == null ? null : visibility.cardId(c.getAttachedTo()),
                counters(c.getCounters()),
                keywords(s.getKeywords()),
                c.isEmblem(),
                otherFace(c),
                currentText(s),
                // Like the set code: a face-down card's rarity would hint at the card below.
                c.isFaceDown() || s.getRarity() == null ? null : s.getRarity().toString(),
                c.isSplitCard() && !c.isFaceDown()
                        ? CardFrame.split(c.getLeftSplitState(), c.getRightSplitState())
                        : CardFrame.colors(s),
                layout(c),
                parts(c),
                exiledCardIds(c));
    }

    /**
     * The card's other face, if this player may see it (phase 054). Two cases, both decided by Forge's visibility:
     * a double-faced card (transforming, meld or modal) shows its other side to everybody who sees the card
     * (IMayViewCards.mayFlip); a face-down card shows its real face only to players Forge lets look at it
     * (CardView.canFaceDownBeShownTo: its controller, or a player with a "look at" effect). Split, adventure and
     * flip cards carry both halves on one printed card, so they get no other face here.
     */
    private CardFace otherFace(CardView c) {
        CardStateView alt = c.getAlternateState();
        if (alt == null || !visibility.mayView(c)) {
            return null;
        }
        if (c.isFaceDown()) {
            // Checked here directly: AbstractGuiGame.mayFlip allows any face-down card while no current player is set.
            if (!visibility.maySeeFace(c)) {
                return null;
            }
        } else if (!(c.isDoubleFacedCard() || c.isModalCard()) || !visibility.mayFlip(c)) {
            return null;
        }
        return face(alt);
    }

    /** One face or half of a card as CardFace; the caller has already checked that the player may see it. */
    private CardFace face(CardStateView f) {
        boolean creature = f.getType() != null && f.getType().isCreature();
        boolean planeswalker = f.getType() != null && f.getType().isPlaneswalker();
        return new CardFace(
                f.getName(),
                f.getManaCost() == null ? null : f.getManaCost().toString(),
                f.getType() == null ? null : f.getType().toString(),
                f.getOracleText(),
                creature ? f.getPower() : null,
                creature ? f.getToughness() : null,
                planeswalker ? f.getLoyalty() : null,
                faceImageKey(f),
                keywords(f.getKeywords()),
                CardFrame.colors(f));
    }

    /**
     * Whether the printed card has two halves, told apart as Forge's own card renderer does (FCardImageRenderer):
     * a split card, or a card with a secondary state (adventure, omen) or a prepared spell. Null for a face-down
     * card, whose halves would name the card below.
     */
    private static String layout(CardView c) {
        if (c.isFaceDown()) {
            return null;
        }
        if (c.isSplitCard() && c.getLeftSplitState() != null && c.getRightSplitState() != null) {
            return "split";
        }
        if ((c.hasSecondaryState() || c.hasPreparedSpell()) && c.getAlternateState() != null) {
            return "adventure";
        }
        return null;
    }

    /** The halves for layout(c), in printed order; the card itself was already checked with mayView. */
    private List<CardFace> parts(CardView c) {
        String layout = layout(c);
        if ("split".equals(layout)) {
            return List.of(face(c.getLeftSplitState()), face(c.getRightSplitState()));
        }
        if ("adventure".equals(layout)) {
            CardStateView card = c.getState(false);
            CardStateView adventure = c.getState(true);
            // On its adventure (cast as one, or in exile after it) the shown state is the adventure itself.
            if (card.getState() == CardStateName.Secondary || card.getState() == CardStateName.PreparedSpell) {
                CardStateView swap = card;
                card = adventure;
                adventure = swap;
            }
            return List.of(face(card), face(adventure));
        }
        return List.of();
    }

    /**
     * The cards this card has exiled that are still in exile (phase 068), as Forge's own card detail lists them
     * (CardView.getExiledCards). Only ids: the cards themselves come with their exile zone, filtered there like
     * every zone, under the same id (a substitute for a card this player may not identify, phase 087).
     */
    private List<Integer> exiledCardIds(CardView c) {
        List<Integer> out = new ArrayList<>();
        for (CardView exiled : c.getExiledCards()) {
            if (exiled != null && exiled.getZone() == ZoneType.Exile) {
                out.add(visibility.cardId(exiled));
            }
        }
        return out;
    }

    /**
     * The card's text as it is now (phase 056): Forge's rules text and ability text of the shown face, the two parts
     * of CardView.getText() that describe the card itself. The ability text is built from the abilities the card has
     * right now, so it includes abilities gained or lost during the game. The rest of getText() is left out on
     * purpose: its "Remembered" list names cards by CardView.toString, which also names cards in hidden zones (only
     * face-down cards are masked there). Null when Forge has no text. Forge adds HTML for disabled triggers only when
     * the game rule useGrayText is on; the gateway never switches it on.
     */
    private String currentText(CardStateView s) {
        String rules = s.getRulesText();
        String abilities = s.getAbilityText();
        StringBuilder text = new StringBuilder();
        if (rules != null && !rules.isBlank()) {
            text.append(rules.strip()).append("\r\n\r\n");
        }
        if (abilities != null) {
            text.append(abilities.strip());
        }
        String result = text.toString().strip();
        return result.isEmpty() ? null : visibility.text(result);
    }

    /**
     * The card's rules text: Forge's Oracle text. Emblems and other effects in the command zone have none; for
     * them it is the text Forge's own card view composes from their abilities (phase 046).
     */
    private String text(CardView c, CardStateView s) {
        String oracle = s.getOracleText();
        if ((oracle == null || oracle.isBlank()) && c.getZone() == ZoneType.Command) {
            String composed = c.getText();
            return composed == null ? oracle : visibility.text(composed).strip();
        }
        return oracle;
    }

    /**
     * The keywords of the shown face as Forge titles and explains them, in Forge's order. Skips keywords without
     * a title (Forge's internal UNDEFINED ones) and lists the same title and text once (phase 025).
     */
    static List<KeywordState> keywords(KeywordCollectionView keywords) {
        // LinkedHashSet: a set that keeps the order in which entries were added.
        Set<KeywordState> out = new LinkedHashSet<>();
        if (keywords != null) {
            for (KeywordView k : keywords) {
                String title = k.title();
                if (k.keyword() != Keyword.UNDEFINED && title != null && !title.isBlank()) {
                    String reminder = k.reminderText() == null ? "" : k.reminderText();
                    String doubled = doubledFrom(k, title);
                    if (doubled != null) {
                        String single = doubled.substring("from ".length());
                        title = title.replace(doubled, single);
                        reminder = reminder.replace(doubled, single);
                    }
                    out.add(new KeywordState(title.strip(), reminder.strip()));
                }
            }
        }
        return List.copyOf(out);
    }

    /**
     * Forge 2.0.16 text bug: a keyword written as "Protection from red" (card scripts, ProtectEffect) keeps "from
     * red" as its type, so the title reads "Protection from from red" and the reminder "... by from red" (same for
     * Hexproof). Returns that "from red" when Forge's title has the doubled word, else null. Only the shown text is
     * mended; the keyword itself stays Forge's. Drop this once Forge fixes KeywordWithType.parse.
     */
    private static String doubledFrom(KeywordView k, String title) {
        String original = k.original();
        String prefix = k.keyword() + " ";
        if (original == null || !title.contains("from from ") || !original.startsWith(prefix + "from ")) {
            return null;
        }
        return original.substring(prefix.length());
    }

    /** Forge's own counter names as they are ("+1/+1", "Charge", "Flying"); the client may translate them. */
    static Map<String, Integer> counters(Multiset<CounterType> counters) {
        Map<String, Integer> out = new LinkedHashMap<>();
        if (counters != null) {
            for (Multiset.Entry<CounterType> e : counters.entrySet()) {
                out.put(e.getElement().getName(), e.getCount());
            }
        }
        return out;
    }

    /** Image id of one face for this player (phase 054); the caller has already checked that the face may be seen. */
    private String faceImageKey(CardStateView face) {
        PlayerView you = visibility.you();
        if (images == null || you == null) {
            return null;
        }
        return images.idFor(face.getImageKey(List.of(you)));
    }

    /**
     * The image id of the card's current face for this player, or null. Same visibility as the name:
     * nothing unless Forge's mayView allows it, and nothing for face-down cards (the client draws its
     * own card back there; Forge's own face-down key would only say "morph", "manifest", ...).
     * Which printing and face it is comes from Forge's image key (getImageKey with this player as viewer).
     */
    String imageKey(CardView c) {
        PlayerView you = visibility.you();
        if (images == null
                || c == null
                || (you == null && !visibility.forSpectators())
                || c.isFaceDown()
                || !visibility.mayView(c)) {
            return null;
        }
        CardStateView s = c.getCurrentState();
        if (s == null) {
            return null;
        }
        // Spectators (phase 051) see a card only when every player may: the key as all of them see it.
        Iterable<PlayerView> viewers =
                you != null ? List.of(you) : gui.getGameView().getPlayers();
        return images.idFor(s.getImageKey(viewers));
    }

    static String zoneName(ZoneType z) {
        if (z == null) {
            return "other";
        }
        return switch (z) {
            case Battlefield, Hand, Graveyard, Exile, Command, Library, Stack ->
                z.name().toLowerCase(Locale.ROOT);
            default -> "other";
        };
    }
}
