import type { StackItemState } from "@forge-table/protocol";
import { useT } from "../i18n/I18nContext.tsx";
import { NO_MARKS, type Marks } from "../game/marks.ts";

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
  return (
    <section className="stack" aria-label={t("stack.heading")}>
      <h2 className="stack__heading">{t("stack.heading")}</h2>
      {stack.length === 0 ? (
        <p className="muted">{t("stack.empty")}</p>
      ) : (
        <ol className="stack__list">
          {stack.map((item) => {
            const owner = playerName(item.controllerId);
            const body = (
              <>
                {owner && <span className="stack__owner">{owner}</span>}
                <span className="stack__text">{item.text}</span>
              </>
            );
            const sourceId = item.sourceCardId;
            const mark = marks.stack(item.id);
            const className = `stack__item ${mark ? `stack__item--${mark}` : ""}`;
            const common = { className, "data-ref": `stack:${item.id}`, "data-mark": mark ?? undefined };
            return (
              <li key={item.id}>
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
