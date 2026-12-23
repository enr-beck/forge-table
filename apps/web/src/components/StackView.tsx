import { useState } from "react";
import type { CardState, StackItemState } from "@forge-table/protocol";
import { useT } from "../i18n/I18nContext.tsx";
import { NO_MARKS, type Marks } from "../game/marks.ts";
import { stackPieces } from "../game/stackText.ts";
import { imageUrl } from "../game/cardImages.ts";
import { useDraggablePanel } from "./useDraggablePanel.ts";
import { useCardImages } from "./CardImages.tsx";
import { useCardNames } from "./CardNames.tsx";

const NO_CARDS: ReadonlyMap<number, CardState> = new Map();

/**
 * The stack, top item first (Forge's order). An item Forge offers as a target sends selectStackItem;
 * other items with a source card send selectCard for that card. Abilities also offer auto-yield (phase 018):
 * Forge then passes for them by itself; the chosen ones are listed in the settings and can be taken back there.
 * Nothing on the stack = nothing shown. It always starts open; with only your own spells and abilities on it
 * (collapsible) it can be folded to a small header, until the stack changes hands or is empty.
 */
export function StackView({
  stack,
  cards = NO_CARDS,
  playerName,
  onSelectCard,
  onSelectStackItem = () => {},
  marks = NO_MARKS,
  onStartAutoYield = () => {},
  onPassUntilEmpty = () => {},
  collapsible = false,
}: {
  stack: readonly StackItemState[];
  /** The cards this player can see, by id (cardIndex): their names are marked in the texts. */
  cards?: ReadonlyMap<number, CardState>;
  playerName: (id: number | null) => string | null;
  onSelectCard: (cardId: number) => void;
  onSelectStackItem?: (stackId: number) => void;
  marks?: Marks;
  onStartAutoYield?: (stackId: number) => void;
  onPassUntilEmpty?: () => void;
  /** Can be folded: everything on the stack is your own (see GameTable). */
  collapsible?: boolean;
}) {
  const t = useT();
  const images = useCardImages();
  const names = useCardNames();
  const [folded, setFolded] = useState(false);
  const panel = useDraggablePanel("stack");
  if (stack.length === 0) return null;
  if (collapsible && folded) {
    return (
      <section className="stack stack--collapsed" aria-label={t("stack.heading")} {...panel.panelProps}>
        <button
          type="button"
          className="stack__open panel-handle"
          aria-expanded={false}
          title={t("panel.moveHint")}
          onClick={() => setFolded(false)}
          {...panel.handleProps}
        >
          {t("stack.collapsed", { n: stack.length })}
        </button>
      </section>
    );
  }
  return (
    <section className="stack" aria-label={t("stack.heading")} {...panel.panelProps}>
      <h2 className="stack__heading panel-handle" title={t("panel.moveHint")} {...panel.handleProps}>
        {t("stack.heading")}
        {collapsible && (
          <button
            type="button"
            className="stack__fold"
            aria-expanded={true}
            aria-label={t("stack.fold")}
            title={t("stack.fold")}
            onClick={() => setFolded(true)}
          >
            ▾
          </button>
        )}
      </h2>
      <ol className="stack__list">
        {stack.map((item) => {
          const owner = playerName(item.controllerId);
          const url =
            images.enabled && item.imageKey !== null ? imageUrl(item.imageKey, images.standardArt, images.style) : null;
          const body = (
            <>
              {url !== null && <StackThumb url={url} art={images.style === "art"} />}
              <span className="stack__body">
                {owner && <span className="stack__owner">{owner}</span>}
                <span className="stack__text">
                  {stackPieces(item, stack, cards).map((piece, i) =>
                    typeof piece === "string" ? (
                      piece
                    ) : (
                      <span key={i} className="stack__card">
                        {piece.text === piece.name ? names.of(piece.name) : piece.text}
                      </span>
                    ),
                  )}
                </span>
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
              {item.autoYield === false && (
                <button
                  type="button"
                  className="button stack__yield"
                  title={t("stack.autoYieldHint")}
                  onClick={() => onStartAutoYield(item.id)}
                >
                  {t("stack.autoYield")}
                </button>
              )}
            </li>
          );
        })}
      </ol>
      <button
        type="button"
        className="button stack__pass"
        title={t("stack.passUntilEmptyHint")}
        onClick={onPassUntilEmpty}
      >
        {t("stack.passUntilEmpty")}
      </button>
    </section>
  );
}

/** Small image of the spell's source card; hidden again if it cannot be loaded (the text stays). */
function StackThumb({ url, art }: { url: string; art: boolean }) {
  const [failed, setFailed] = useState(false);
  if (failed) return null;
  return (
    <img
      className={`stack__thumb ${art ? "stack__thumb--art" : ""}`}
      src={url}
      alt=""
      loading="lazy"
      onError={() => setFailed(true)}
    />
  );
}
