import type { StackItemState } from "@forge-table/protocol";
import { useT } from "../i18n/I18nContext.tsx";

/** The stack, top item first (Forge's order). Items with a source card send selectCard for that card. */
export function StackView({
  stack,
  playerName,
  onSelectCard,
}: {
  stack: readonly StackItemState[];
  playerName: (id: number | null) => string | null;
  onSelectCard: (cardId: number) => void;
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
            return (
              <li key={item.id}>
                {sourceId !== null ? (
                  <button type="button" className="stack__item" onClick={() => onSelectCard(sourceId)}>
                    {body}
                  </button>
                ) : (
                  <div className="stack__item">{body}</div>
                )}
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}
