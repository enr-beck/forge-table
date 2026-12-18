import { useState } from "react";
import type { StackItemState } from "@forge-table/protocol";
import { useT } from "../i18n/I18nContext.tsx";
import { NO_MARKS, type Marks } from "../game/marks.ts";
import { imageUrl } from "../game/cardImages.ts";
import { useCardImages } from "./CardImages.tsx";

/**
 * The stack, top item first (Forge's order). An item Forge offers as a target sends selectStackItem;
 * other items with a source card send selectCard for that card.
 */
export function StackView({
  stack,
  playerName,
  onSelectCard,
  onSelectStackItem = () => {},
  marks = NO_MARKS,
}: {
  stack: readonly StackItemState[];
  playerName: (id: number | null) => string | null;
  onSelectCard: (cardId: number) => void;
  onSelectStackItem?: (stackId: number) => void;
  marks?: Marks;
}) {
  const t = useT();
  const images = useCardImages();
  return (
    <section className="stack" aria-label={t("stack.heading")}>
      <h2 className="stack__heading">{t("stack.heading")}</h2>
      {stack.length === 0 ? (
        <p className="muted">{t("stack.empty")}</p>
      ) : (
        <ol className="stack__list">
          {stack.map((item) => {
            const owner = playerName(item.controllerId);
            const url = images.enabled && item.imageKey !== null ? imageUrl(item.imageKey) : null;
            const body = (
              <>
                {url !== null && <StackThumb url={url} />}
                <span className="stack__body">
                  {owner && <span className="stack__owner">{owner}</span>}
                  <span className="stack__text">{item.text}</span>
                </span>
              </>
            );
            const sourceId = item.sourceCardId;
            const mark = marks.stack(item.id);
            const className = `stack__item ${mark ? `stack__item--${mark}` : ""}`;
            const common = { className, "data-ref": `stack:${item.id}`, "data-mark": mark ?? undefined };
            return (
              <li
                key={item.id}
                onMouseEnter={url === null ? undefined : (e) => images.preview({ url, card: null }, e.clientX)}
                onMouseLeave={url === null ? undefined : () => images.preview(null)}
              >
                {mark !== null ? (
                  <button type="button" {...common} onClick={() => onSelectStackItem(item.id)}>
                    {body}
                  </button>
                ) : sourceId !== null ? (
                  <button type="button" {...common} onClick={() => onSelectCard(sourceId)}>
                    {body}
                  </button>
                ) : (
                  <div {...common}>{body}</div>
                )}
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}

/** Small image of the spell's source card; hidden again if it cannot be loaded (the text stays). */
function StackThumb({ url }: { url: string }) {
  const [failed, setFailed] = useState(false);
  if (failed) return null;
  return <img className="stack__thumb" src={url} alt="" loading="lazy" onError={() => setFailed(true)} />;
}
