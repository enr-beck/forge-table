import { useCardNames } from "./CardNames.tsx";
import { useCallback, useRef, useState, type CSSProperties } from "react";
import { MANA_COLORS, type CardState, type ManaColor, type PlayerState } from "@forge-table/protocol";
import { useT } from "../i18n/I18nContext.tsx";
import type { MessageKey } from "../i18n/index.ts";
import { attackPiles, battlefieldRows, PILE_STRIP } from "../game/battlefield.ts";
import { cardImageUrl } from "../game/cardImages.ts";
import { SeasonHat } from "./Season.tsx";
import { Battlefield } from "./BattlefieldRow.tsx";
import { Card } from "./Card.tsx";
import { CardBack } from "./CardBack.tsx";
import { useCardImages } from "./CardImages.tsx";
import { LifeChanges } from "./LifeChanges.tsx";
import { Hand, OpponentHand } from "./Hand.tsx";
import { NO_MARKS, type CardMark, type CombatRole, type Marks } from "../game/marks.ts";
import type { DragPlay } from "../game/dragPlay.ts";
import { useDropZone } from "./useDropZone.ts";
import { useDismiss } from "./useDismiss.ts";

interface PlayerAreaProps {
  readonly player: PlayerState;
  readonly isYou: boolean;
  /** A spectator's table (phase 051): this lower player's hand is shown face down, like an opponent's. */
  readonly handFaceDown?: boolean;
  readonly isActive: boolean;
  /** Card id Forge's prompt points at. */
  readonly highlightCardId: number | null;
  readonly onSelectCard: (card: CardState) => void;
  readonly onSelectPlayer: (playerId: number) => void;
  /** The whole pile attacks (phase 076): its cards, the clicked one first. */
  readonly onAttackPile?: (cardIds: readonly number[]) => void;
  readonly onUseMana?: (color: ManaColor) => void;
  /** Highlights from Forge's selection; default none. */
  readonly marks?: Marks;
  readonly combatRoles?: ReadonlyMap<number, CombatRole>;
  /** Drag & drop of your hand cards (GameTable); omitted = no dragging. */
  readonly drag?: DragPlay | undefined;
  /** Setting "Enlarge hand cards" in percent (your half only). */
  readonly handZoom?: number;
  /** Your hand is shown elsewhere (large, at the mulligan): the edge stays empty. */
  readonly handHidden?: boolean;
  /** Hand cards still on their way from the library (DrawnCards): their place in the hand stays empty meanwhile. */
  readonly arrivingIds?: ReadonlySet<number>;
  /** Setting "Lift playable hand cards": your hand cards Forge marks as usable stick out further. */
  readonly liftPlayable?: boolean;
  /** Setting "Graveyard before the library" (phase 047), for both players. */
  readonly graveyardFirst?: boolean;
  /** An opponent shown small beside the large one (phase 050): same content, smaller cards, a narrower edge. */
  readonly compact?: boolean;
  /**
   * Every card this player may see, by id (GameTable): the cards a permanent holds in exile are looked up here, also
   * from other players' exile (phase 068). Omitted = none shown.
   */
  readonly cardsById?: ReadonlyMap<number, CardState>;
}

/** Hand cards with these marks can be dragged: playable ones, also while a tip points at them. */
const DRAGGABLE: ReadonlySet<CardMark | null> = new Set<CardMark | null>(["actionable", "tip"]);

const NO_IDS: ReadonlySet<number> = new Set();

const NO_ROLES: ReadonlyMap<number, CombatRole> = new Map();

/**
 * One player's half of the table: creatures next to the middle, behind them lands (left) and other permanents
 * (right), at the outer edge name, life, zones and hand. The opponent's half is the same, mirrored.
 * Every battlefield card is clickable; Forge decides what a click means.
 */
export function PlayerArea(props: PlayerAreaProps) {
  const { player, isYou, isActive, highlightCardId, onSelectCard, onSelectPlayer, onUseMana } = props;
  const marks = props.marks ?? NO_MARKS;
  const roles = props.combatRoles ?? NO_ROLES;
  const t = useT();
  const names = useCardNames();
  const playerMark = marks.player(player.id);
  // Drag & drop (state in GameTable): only cards Forge marks "actionable" can be dragged. Dropped on
  // your battlefield = play it (same selectCard as a click); dropped on a card or player = play it with
  // that target, if Forge offers it (game/dragPlay.ts). Forge decides what happens. Only Forge's possible
  // targets of the card take it (phase 047); elsewhere on the opponent's side a drop does nothing.
  const dragged = props.drag?.dragged ?? null;
  const drag = props.drag;
  const dragHandlers = drag ? { onStart: drag.start, onEnd: drag.end } : undefined;
  // Every other hand card can be dragged too, but only to move it within the hand (phase 048).
  const reorderHandlers = drag ? { onStart: drag.startReorder, onEnd: drag.end } : undefined;
  const dropOn = (target: { kind: "card" | "player"; id: number }) =>
    drag && dragged !== null && !(target.kind === "card" && target.id === dragged.id) && drag.accepts(target)
      ? () => drag.dropOnTarget(target)
      : undefined;
  // Declaring blockers: your creatures can be dragged onto an attacker. Declaring attackers (phase 050): onto an
  // opponent or one of their planeswalkers or battles; Forge decides whether it may be attacked.
  const attacking = drag !== undefined && drag.draggedCreature !== null && drag.attackers.has(drag.draggedCreature.id);
  const blockHandlers = drag ? { onStart: drag.startCreatureDrag, onEnd: drag.end } : undefined;
  const dropOnCard = (card: CardState) =>
    drag && drag.draggedCreature !== null
      ? attacking
        ? !isYou && isDefenderCard(card)
          ? () => drag.dropOnDefender({ kind: "card", id: card.id })
          : undefined
        : roles.get(card.id) === "attacking"
          ? () => drag.dropOnAttacker(card.id)
          : undefined
      : dropOn({ kind: "card", id: card.id });
  const battlefieldDrop = useDropZone(
    isYou && drag && dragged !== null && !drag.reorderOnly ? drag.dropOnBattlefield : undefined,
  );
  const avatarDrop = useDropZone(
    attacking
      ? isYou
        ? undefined
        : () => drag.dropOnDefender({ kind: "player", id: player.id })
      : dropOn({ kind: "player", id: player.id }),
  );
  const battlefieldClass = [
    "battlefield",
    isYou && dragged !== null && !drag?.reorderOnly ? "battlefield--drop-target" : "",
    battlefieldDrop.hover ? "battlefield--drop-hover" : "",
  ]
    .filter(Boolean)
    .join(" ");
  // Emblems stay in Forge's command zone, but are shown with the other permanents (phase 046): a pile at the
  // edge would hide them. The command zone pile keeps the commander and Forge's other effects.
  // So are the avatars of Momir Basic and MoJhoSto (phase 073, owner's choice): you use them every turn.
  const onBattlefield = (c: CardState) => c.emblem || isAvatarCard(c);
  const emblems = player.command.filter(onBattlefield);
  const command = player.command.filter((c) => !onBattlefield(c));
  // Cards a permanent holds in exile (phase 068, Forge's "exiled with"): a copy lies behind it like an attachment,
  // to look at; the card itself stays in its owner's exile.
  const exiledUnder = exiledCopies(player.battlefield, props.cardsById);
  const exiledHost = new Map(exiledUnder.map((c) => [c.id, c.attachedToId]));
  const rows = battlefieldRows([...player.battlefield, ...exiledUnder, ...emblems], roles);
  const { onAttackPile } = props;
  const pilesToAttack = attackPiles(rows, isYou && onAttackPile && drag ? drag.attackers : NO_IDS);
  // Your hand cards without a mark are dimmed while Forge marks others, so the usable ones stand out. Not the
  // battlefield: Forge does not mark lands and mana creatures at priority, dimmed they would look unusable,
  // and the board must stay easy to read. Never the opponent's cards.
  const dimmed = (card: CardState) => marks.dimUnmarked && marks.card(card.id) === null;
  const battlefieldCard = (card: CardState) => {
    const host = exiledHost.get(card.id);
    if (host !== undefined) {
      const hostName = player.battlefield.find((c) => c.id === host)?.name ?? "";
      return (
        <div className="exiled-under" title={t("card.exiledWith", { name: names.of(hostName) })}>
          <Card card={card} />
        </div>
      );
    }
    const pile = pilesToAttack.get(card.id);
    if (pile === undefined || !onAttackPile) return permanent(card);
    return (
      <>
        {permanent(card)}
        <button
          type="button"
          className="button button--primary pile-attack"
          // Middle of the pile: half of the visible strips left of the top card. Custom properties are not part of
          // React's CSSProperties type.
          style={{ "--pile-back": ((pile.length - 1) * PILE_STRIP) / 2 } as CSSProperties}
          aria-label={t("attack.pileLabel", { n: pile.length, name: names.of(card.name ?? "") })}
          title={t("attack.pileLabel", { n: pile.length, name: names.of(card.name ?? "") })}
          onClick={() => onAttackPile(pile)}
        >
          ⚔ {t("attack.pile", { n: pile.length })}
        </button>
      </>
    );
  };
  const permanent = (card: CardState) => (
    <Card
      card={card}
      highlighted={card.id === highlightCardId}
      mark={marks.card(card.id)}
      combatRole={roles.get(card.id) ?? null}
      onClick={onSelectCard}
      drag={isYou && (drag?.blockers.has(card.id) || drag?.attackers.has(card.id)) ? blockHandlers : undefined}
      lifted={isYou && drag?.liftedId === card.id}
      onDropHere={dropOnCard(card)}
    />
  );

  const avatar = (
    <button
      type="button"
      className={`avatar ${isActive ? "avatar--active" : ""} ${player.hasPriority ? "avatar--priority" : ""} ${playerMark ? `avatar--${playerMark}` : ""} ${avatarDrop.hover ? "avatar--drop-hover" : ""}`}
      data-ref={`player:${player.id}`}
      data-mark={playerMark ?? undefined}
      aria-label={t("player.select", { name: player.name })}
      title={player.hasPriority ? `${player.name}: ${t("player.priority")}` : player.name}
      onClick={() => onSelectPlayer(player.id)}
      {...avatarDrop.props}
    >
      {isYou && <SeasonHat />}
      <span className="avatar__life" title={t("player.life")}>
        {player.life}
      </span>
      <span className="avatar__name">{player.name}</span>
      {player.out && <span className="avatar__out">{t("player.out")}</span>}
      <LifeChanges life={player.life} />
    </button>
  );
  const stats = (
    <div className="player-area__stats">
      {(!isYou || props.handFaceDown) && <Stat label={t("player.hand")} value={player.handSize} />}
      {player.poison > 0 && <Stat label={t("player.poison")} value={player.poison} />}
      {/* Other counters on the player (phase 054): energy, experience, rad, ... with Forge's name where we have none. */}
      {Object.entries(player.counters)
        .filter(([, n]) => n > 0)
        .map(([name, n]) => (
          <Stat key={`counter:${name}`} label={t.optional(`playerCounter.${name.toLowerCase()}`, name)} value={n} />
        ))}
      {/* Commander (phase 039): casts from the command zone and commander damage taken, as Forge counts them. */}
      {player.commanders
        .filter((c) => c.casts > 0)
        .map((c) => (
          <Stat
            key={`cast:${c.name}`}
            label={t("player.commanderCasts")}
            value={c.casts}
            title={t("player.commanderCastsTitle", { name: names.of(c.name), n: c.casts })}
          />
        ))}
      {player.commanderDamage.map((d) => (
        <Stat
          key={`damage:${d.ownerId}:${d.commander}`}
          label={t("player.commanderDamage")}
          value={d.damage}
          title={t("player.commanderDamageTitle", { name: names.of(d.commander), n: d.damage })}
        />
      ))}
      <ManaPool pool={player.manaPool} onUseMana={onUseMana} />
    </div>
  );
  const library = (
    <div className="zone-counter" title={`${t("player.library")} ${player.librarySize}`}>
      <div className="zone-pile zone-pile--library">
        <CardBack ownerId={player.id} />
        <span className="zone-pile__count">{player.librarySize}</span>
      </div>
      <span className="zone-counter__label">{t("player.library")}</span>
    </div>
  );
  const graveyard = (
    <ZoneCounter labelKey="player.graveyard" cards={player.graveyard} onSelectCard={onSelectCard} marks={marks} />
  );
  const graveyardFirst = props.graveyardFirst ?? false;
  const zones = (
    <div className="zones">
      {graveyardFirst ? graveyard : library}
      {graveyardFirst ? library : graveyard}
      <ZoneCounter labelKey="player.exile" cards={player.exile} onSelectCard={onSelectCard} marks={marks} />
      {command.length > 0 && (
        <ZoneCounter labelKey="player.command" cards={command} onSelectCard={onSelectCard} marks={marks} />
      )}
    </div>
  );

  const edge = isYou ? (
    <div className="player-area__edge">
      <div className="player-area__info">
        <div className="player-area__name-row">
          {avatar}
          {stats}
        </div>
        {zones}
      </div>
      {props.handFaceDown ? (
        <OpponentHand cards={player.hand} size={player.handSize} ownerId={player.id}>
          {(card) => <Card key={card.id} card={card} />}
        </OpponentHand>
      ) : (
        <Hand
          cards={props.handHidden ? [] : player.hand}
          zoom={props.handZoom ?? 0}
          dragging={dragged !== null}
          draggedId={dragged?.id ?? null}
          onMove={drag?.dropInHand}
          lift={props.liftPlayable ?? false}
        >
          {(card) => (
            <Card
              key={card.id}
              card={card}
              highlighted={card.id === highlightCardId}
              mark={marks.card(card.id)}
              dimmed={dimmed(card)}
              onClick={onSelectCard}
              drag={DRAGGABLE.has(marks.card(card.id)) ? dragHandlers : reorderHandlers}
              lifted={drag?.liftedId === card.id}
              arriving={props.arrivingIds?.has(card.id) ?? false}
            />
          )}
        </Hand>
      )}
    </div>
  ) : (
    <div className="player-area__edge">
      <div className="player-area__info">
        {avatar}
        {stats}
      </div>
      {/* Small (phase 050): the hand only as "Hand N" beside the name, unless Forge shows one of its cards. */}
      {(!props.compact || player.hand.length > 0) && (
        <OpponentHand
          cards={player.hand}
          size={props.compact ? player.hand.length : player.handSize}
          ownerId={player.id}
        >
          {(card) => (
            <Card key={card.id} card={card} highlighted={card.id === highlightCardId} mark={marks.card(card.id)} />
          )}
        </OpponentHand>
      )}
      {zones}
    </div>
  );

  // Mirrored with CSS (column-reverse): your creatures are the upper row, the opponent's the lower one.
  return (
    <section
      className={`player-area ${isYou ? "player-area--you" : "player-area--opponent"} ${props.compact ? "player-area--compact" : ""} ${player.out ? "player-area--out" : ""}`}
      aria-label={player.name}
      data-player={player.id}
    >
      <Battlefield
        rows={rows}
        className={battlefieldClass}
        aria-label={t("player.battlefield")}
        {...battlefieldDrop.props}
      >
        {battlefieldCard}
      </Battlefield>
      {edge}
    </section>
  );
}

function Stat({ label, value, title }: { label: string; value: number; title?: string }) {
  return (
    <span className="stat" title={title}>
      <span className="stat__label">{label}</span> <span className="stat__value">{value}</span>
    </span>
  );
}

/**
 * Zone shown as a small pile with its top card and size; click expands the card list. Cards inside stay clickable;
 * a click anywhere else (or Escape) closes it.
 */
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
  const root = useRef<HTMLSpanElement>(null);
  const close = useCallback(() => setOpen(false), []);
  useDismiss(root, open, close);
  // A closed zone still shows that Forge offers one of its cards (e.g. a target in a graveyard).
  const marked = cards.some((c) => marks.card(c.id) !== null);
  return (
    <span className="zone-counter" ref={root}>
      <button
        type="button"
        className={`zone-counter__toggle ${marked ? "zone-counter__toggle--marked" : ""}`}
        aria-expanded={open}
        aria-label={`${t(labelKey)} ${cards.length}`}
        onClick={() => setOpen(!open)}
      >
        <span className="zone-pile">
          {/* Forge appends to these zones: the last card is the top one. */}
          <PileTop card={cards[cards.length - 1]} />
          <span className="zone-pile__count">{cards.length}</span>
        </span>
        <span className="zone-counter__label">{t(labelKey)}</span>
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

/** Top card of a zone pile: its image, a card back, or (images off, none known) its name. */
function PileTop({ card }: { card: CardState | undefined }) {
  const images = useCardImages();
  const names = useCardNames();
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  if (!card) return null;
  if (card.hidden || card.faceDown) return <CardBack ownerId={card.ownerId} />;
  const url = images.enabled ? cardImageUrl(card, images.standardArt, images.style) : null;
  if (url === null || url === failedUrl) return <span className="zone-pile__name">{names.of(card.name ?? "")}</span>;
  const image = <img className="zone-pile__image" src={url} alt="" onError={() => setFailedUrl(url)} />;
  if (images.style === "full") return image;
  return (
    <span className="zone-pile__art">
      <span className="zone-pile__name">{names.of(card.name ?? "")}</span>
      {image}
    </span>
  );
}

/** Floating mana, only the colours there is some of; in your own pool each one is a button → useMana. */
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
      {MANA_COLORS.filter((color) => pool[color] > 0).map((color) => {
        const amount = pool[color];
        const name = t(`mana.${color}`);
        const className = `mana-symbol mana-symbol--${color.toLowerCase()}`;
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

/** A Vanguard card (by its type line), whose abilities work from the command zone. */
function isAvatarCard(card: CardState): boolean {
  return /\bVanguard\b/.test(card.typeLine ?? "");
}

/** A card that can be attacked: a planeswalker or battle (by its type line). Forge still decides whether it may be. */
function isDefenderCard(card: CardState): boolean {
  return /\b(Planeswalker|Battle)\b/.test(card.typeLine ?? "");
}

/**
 * Copies of the cards the permanents hold in exile (CardState.exiledCardIds, phase 068), each attached to the
 * permanent that exiled it, so the battlefield lays it out behind that card. Untapped and without its own marks.
 */
function exiledCopies(battlefield: readonly CardState[], cardsById?: ReadonlyMap<number, CardState>): CardState[] {
  if (cardsById === undefined) return [];
  return battlefield.flatMap((host) =>
    host.exiledCardIds.flatMap((id) => {
      const card = cardsById.get(id);
      return card === undefined || card.zone !== "exile" ? [] : [{ ...card, attachedToId: host.id, tapped: false }];
    }),
  );
}
