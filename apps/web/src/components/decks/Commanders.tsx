import { useEffect, useMemo, useRef, useState } from "react";
import type { DraftCard } from "@forge-table/protocol";
import { parseDeckText } from "../../decks/deckText.ts";
import { cardImageUrl } from "../../game/cardImages.ts";
import { draftCardState } from "../../game/draft.ts";
import { useT } from "../../i18n/I18nContext.tsx";
import { Card } from "../Card.tsx";
import { useCardImages } from "../CardImages.tsx";
import { useCardNames } from "../CardNames.tsx";
import { CardMentionText, useCardMentions } from "./CardMentionText.tsx";
import { useCardsByName } from "./DeckLookup.tsx";

/** "Commander: Lathril, Blade of the Elves"; hovering a name shows the card. Nothing for a deck without a commander. */
export function CommanderLine({ names }: { names: readonly string[] }) {
  const t = useT();
  const cardNames = useCardNames();
  const mentions = useCardMentions();
  if (names.length === 0) return null;
  const marked = names.map((name) => `[[${cardNames.of(name)}|${name}]]`).join(" + ");
  return (
    <span className="commander-line small">
      {t("decks.commanderLine")} <CardMentionText text={marked} mentions={mentions} />
    </span>
  );
}

/** The same line for a deck's text list. */
export function DeckCommanderLine({ text }: { text: string }) {
  const names = useMemo(() => parseDeckText(text).commander.map((c) => c.name), [text]);
  return <CommanderLine names={names} />;
}

/**
 * The commanders' artworks, small, for the row of a deck in a list. The caller asks Forge for the cards of all rows at
 * once. Nothing with card images switched off, or for a card without an image.
 */
export function CommanderArts({
  names,
  cards,
  onClick,
}: {
  names: readonly string[];
  /** Forge's cards by lower-case name (useCardsByName). */
  cards: Readonly<Record<string, DraftCard>>;
  /** A click on an artwork does the same as one on the row. */
  onClick: () => void;
}) {
  const images = useCardImages();
  if (names.length === 0 || !images.enabled) return null;
  return (
    <div className="commander-arts">
      {names.map((name) => {
        const card = cards[name.toLowerCase()];
        return card && <CommanderArt key={name} card={card} onClick={onClick} />;
      })}
    </div>
  );
}

/** One artwork, always from a regular printing as in Card.tsx; hovering it shows the whole card with its artist line. */
function CommanderArt({ card, onClick }: { card: DraftCard; onClick: () => void }) {
  const images = useCardImages();
  // An artwork that disappears under the pointer (row opened, list filtered) gets no mouseleave: close its preview.
  const closePreview = useRef<(() => void) | null>(null);
  useEffect(() => () => closePreview.current?.(), []);
  const [failed, setFailed] = useState(false);
  const state = useMemo(() => draftCardState(card, 0), [card]);
  const art = cardImageUrl(state, true, "art");
  if (art === null || failed) return null;
  const target = { url: cardImageUrl(state, images.standardArt), card: state };
  return (
    <img
      className="commander-art"
      src={art}
      alt=""
      loading="lazy"
      onError={() => setFailed(true)}
      onClick={onClick}
      onMouseEnter={(e) => {
        closePreview.current = () => images.preview(null);
        images.hover(target, e);
      }}
      onMouseLeave={() => {
        closePreview.current = null;
        images.preview(null);
      }}
    />
  );
}

/** The commanders' cards, large enough to read. Until Forge has answered, a frame with the name. */
export function CommanderCards({ names }: { names: readonly string[] }) {
  const cardNames = useCardNames();
  const cards = useCardsByName(names);
  if (names.length === 0) return null;
  return (
    <div className="commander-cards">
      {names.map((name, i) => {
        const card = cards[name.toLowerCase()];
        return card ? (
          <Card key={name} card={draftCardState(card, i)} printed />
        ) : (
          <div key={name} className="card deck-cards__placeholder">
            {cardNames.of(name)}
          </div>
        );
      })}
    </div>
  );
}
