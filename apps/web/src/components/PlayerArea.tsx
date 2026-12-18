import { useState } from "react";
import { MANA_COLORS, type CardState, type ManaColor, type PlayerState } from "@forge-table/protocol";
import { useT } from "../i18n/I18nContext.tsx";
import type { MessageKey } from "../i18n/index.ts";
import { withAttachments } from "../game/display.ts";
import { Card } from "./Card.tsx";
import { NO_MARKS, type CombatRole, type Marks } from "../game/marks.ts";

interface PlayerAreaProps {
  readonly player: PlayerState;
  readonly isYou: boolean;
  readonly isActive: boolean;
  /** Card id Forge's prompt points at. */
  readonly highlightCardId: number | null;
  readonly onSelectCard: (card: CardState) => void;
  readonly onSelectPlayer: (playerId: number) => void;
  readonly onUseMana?: (color: ManaColor) => void;
  /** Highlights from Forge's selection; default none. */
  readonly marks?: Marks;
  readonly combatRoles?: ReadonlyMap<number, CombatRole>;
}

const NO_ROLES: ReadonlyMap<number, CombatRole> = new Map();

/** One player's half of the table. Every battlefield card is clickable; Forge decides what a click means. */
export function PlayerArea(props: PlayerAreaProps) {
  const { player, isYou, isActive, highlightCardId, onSelectCard, onSelectPlayer, onUseMana } = props;
  const marks = props.marks ?? NO_MARKS;
  const roles = props.combatRoles ?? NO_ROLES;
  const t = useT();
  const playerMark = marks.player(player.id);
  // Hand card being dragged. Dropping it on your battlefield = the same selectCard as a click;
  // only cards Forge marks "actionable" can be dragged, Forge decides what happens.
  const [dragged, setDragged] = useState<CardState | null>(null);
  const [dropHover, setDropHover] = useState(false);
  const endDrag = () => {
    setDragged(null);
    setDropHover(false);
  };
  const dragHandlers = { onStart: setDragged, onEnd: endDrag };
  const dropZone =
    isYou && dragged !== null
      ? {
          onDragOver: (e: React.DragEvent) => {
            e.preventDefault(); // allows the drop
            e.dataTransfer.dropEffect = "move";
            setDropHover(true);
          },
          onDragLeave: (e: React.DragEvent) => {
            if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDropHover(false);
          },
          onDrop: (e: React.DragEvent) => {
            e.preventDefault();
            onSelectCard(dragged);
            endDrag();
          },
        }
      : {};
  const battlefieldClass = [
    "battlefield",
    isYou && dragged !== null ? "battlefield--drop-target" : "",
    dropHover ? "battlefield--drop-hover" : "",
  ]
    .filter(Boolean)
    .join(" ");
  return (
    <section className={`player-area ${isYou ? "player-area--you" : "player-area--opponent"}`} aria-label={player.name}>
      <header className="player-area__header">
        <button
          type="button"
          className={`avatar ${isActive ? "avatar--active" : ""} ${playerMark ? `avatar--${playerMark}` : ""}`}
          data-ref={`player:${player.id}`}
          data-mark={playerMark ?? undefined}
          aria-label={t("player.select", { name: player.name })}
          onClick={() => onSelectPlayer(player.id)}
        >
          <span className="avatar__name">{player.name}</span>
          <span className="avatar__life" title={t("player.life")}>
            ♥ {player.life}
          </span>
        </button>
        <Stat label={t("player.poison")} value={player.poison} />
        <Stat label={t("player.hand")} value={player.handSize} />
        <Stat label={t("player.library")} value={player.librarySize} />
        <ZoneCounter labelKey="player.graveyard" cards={player.graveyard} onSelectCard={onSelectCard} marks={marks} />
        <ZoneCounter labelKey="player.exile" cards={player.exile} onSelectCard={onSelectCard} marks={marks} />
        {player.command.length > 0 && (
          <ZoneCounter labelKey="player.command" cards={player.command} onSelectCard={onSelectCard} marks={marks} />
        )}
        <ManaPool pool={player.manaPool} onUseMana={onUseMana} />
        {!isYou && player.hand.length > 0 && (
          // Others' hand cards (backs, or revealed ones) are not clickable: the gateway cannot resolve them.
          <span className="hand hand--others" aria-label={t("player.hand")}>
            {player.hand.map((card) => (
              <Card key={card.id} card={card} highlighted={card.id === highlightCardId} mark={marks.card(card.id)} />
            ))}
          </span>
        )}
      </header>

      <div className={battlefieldClass} aria-label={t("player.battlefield")} {...dropZone}>
        {withAttachments(player.battlefield).map(({ card, attached }) => (
          <Card
            key={card.id}
            card={card}
            attached={attached}
            highlighted={card.id === highlightCardId}
            mark={marks.card(card.id)}
            combatRole={roles.get(card.id) ?? null}
            onClick={onSelectCard}
          />
        ))}
      </div>

      {isYou && (
        <div className="hand" aria-label={t("player.hand")}>
          {player.hand.map((card) => (
            <Card
              key={card.id}
              card={card}
              highlighted={card.id === highlightCardId}
              mark={marks.card(card.id)}
              onClick={onSelectCard}
              drag={marks.card(card.id) === "actionable" ? dragHandlers : undefined}
            />
          ))}
        </div>
      )}
    </section>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <span className="stat">
      <span className="stat__label">{label}</span> <span className="stat__value">{value}</span>
    </span>
  );
}

/** Zone shown as "Graveyard 3"; click expands the card list. Cards inside stay clickable. */
export function ZoneCounter({
  labelKey,
  cards,
  onSelectCard,
  marks = NO_MARKS,
}: {
  labelKey: MessageKey;
  cards: readonly CardState[];
  onSelectCard: (card: CardState) => void;
  marks?: Marks;
}) {
  const t = useT();
  const [open, setOpen] = useState(false);
  // A closed zone still shows that Forge offers one of its cards (e.g. a target in a graveyard).
  const marked = cards.some((c) => marks.card(c.id) !== null);
  return (
    <span className="zone-counter">
      <button
        type="button"
        className={`zone-counter__toggle ${marked ? "zone-counter__toggle--marked" : ""}`}
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        {t(labelKey)} {cards.length} {open ? "▴" : "▾"}
      </button>
      {open && (
        <div className="zone-counter__list" role="group" aria-label={t(labelKey)}>
          {cards.length === 0 ? (
            <span className="muted">{t("player.empty")}</span>
          ) : (
            cards.map((c) => <Card key={c.id} card={c} compact mark={marks.card(c.id)} onClick={onSelectCard} />)
          )}
        </div>
      )}
    </span>
  );
}

/** Mana pool; for your own pool each colour with mana is a button → useMana. */
export function ManaPool({
  pool,
  onUseMana,
}: {
  pool: Readonly<Record<ManaColor, number>>;
  onUseMana?: ((color: ManaColor) => void) | undefined;
}) {
  const t = useT();
  return (
    <span className="mana-pool" role="group" aria-label={t("mana.pool")}>
      {MANA_COLORS.map((color) => {
        const amount = pool[color];
        const name = t(`mana.${color}`);
        const className = `mana-symbol mana-symbol--${color.toLowerCase()} ${amount === 0 ? "mana-symbol--empty" : ""}`;
        return onUseMana ? (
          <button
            key={color}
            type="button"
            className={className}
            aria-label={`${t("mana.use", { color: name })}: ${amount}`}
            onClick={() => onUseMana(color)}
          >
            {amount}
          </button>
        ) : (
          <span key={color} className={className} title={name}>
            {amount}
          </span>
        );
      })}
    </span>
  );
}
