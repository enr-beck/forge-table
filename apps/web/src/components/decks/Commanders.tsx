import { useMemo } from "react";
import { parseDeckText } from "../../decks/deckText.ts";
import { draftCardState } from "../../game/draft.ts";
import { useT } from "../../i18n/I18nContext.tsx";
import { Card } from "../Card.tsx";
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

/** The cards that stand for a deck (its commanders, or a card important for it), large enough to read. Until Forge has answered, a frame with the name. */
export function DeckFaceCards({ names }: { names: readonly string[] }) {
  const cardNames = useCardNames();
  const cards = useCardsByName(names);
  if (names.length === 0) return null;
  return (
    <div className="deck-face-cards">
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
