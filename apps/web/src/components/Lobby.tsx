import { useId, useState } from "react";
import { copyText } from "../game/clipboard.ts";
import type { SeatState } from "@forge-table/protocol";
import type { DeckCheck, RoomInfo } from "../game/reducer.ts";
import { useT } from "../i18n/I18nContext.tsx";

/**
 * The room before the game: invite code to share, who sits where, the deck check from the
 * gateway and the ready button. Nothing is decided here; the gateway starts the game when
 * every seat is ready.
 */
export function Lobby({
  room,
  seat,
  deckResult,
  initialDeck,
  onSetDeck,
  onReady,
  onLeave,
}: {
  room: RoomInfo;
  seat: number;
  deckResult: DeckCheck | null;
  initialDeck: string;
  onSetDeck: (deck: string) => void;
  onReady: (ready: boolean) => void;
  onLeave: () => void;
}) {
  const t = useT();
  const id = useId();
  const [deck, setDeck] = useState(initialDeck);
  const [copied, setCopied] = useState(false);
  const me = room.seats.find((s) => s.seat === seat);
  const waitingForFriend = room.seats.some((s) => s.kind === "human" && s.name === null);

  const copy = () => {
    void copyText(room.code).then(setCopied);
  };

  return (
    <div className="lobby">
      <h2>{t("lobby.heading")}</h2>
      <p className="lobby__mode">
        <span className="field__label">{t("mode.label")}</span> <strong>{t(`mode.${room.mode}`)}</strong>
      </p>
      <div className="lobby__code">
        <span className="field__label">{t("lobby.code")}</span>
        <strong className="lobby__code-value" aria-label={t("lobby.code")}>
          {room.code}
        </strong>
        <button type="button" className="button" onClick={copy}>
          {copied ? t("lobby.copied") : t("lobby.copy")}
        </button>
      </div>
      {waitingForFriend && <p className="muted">{t("lobby.shareHint")}</p>}

      <ul className="lobby__seats" aria-label={t("lobby.seats")}>
        {room.seats.map((s) => (
          <SeatRow key={s.seat} seat={s} isMe={s.seat === seat} />
        ))}
      </ul>

      <div className="field">
        <label className="field__label" htmlFor={`${id}-deck`}>
          {t("start.deck")}
        </label>
        <textarea
          id={`${id}-deck`}
          className="input deck-input"
          rows={10}
          value={deck}
          onChange={(e) => setDeck(e.target.value)}
        />
        {deckResult && (
          <span className={deckResult.ok ? "muted" : "lobby__deck-error"} role={deckResult.ok ? "status" : "alert"}>
            {deckResult.ok
              ? t("lobby.deckOk", { n: deckResult.cardCount })
              : t("lobby.deckBad", { text: deckResult.text ?? "" })}
          </span>
        )}
      </div>

      <div className="lobby__buttons">
        <button type="button" className="button" onClick={() => onSetDeck(deck)}>
          {t("lobby.checkDeck")}
        </button>
        <button
          type="button"
          className="button button--primary"
          disabled={!me?.deckOk}
          aria-pressed={me?.ready ?? false}
          onClick={() => onReady(!(me?.ready ?? false))}
        >
          {me?.ready ? t("lobby.notReady") : t("lobby.ready")}
        </button>
        <button type="button" className="button" onClick={onLeave}>
          {t("lobby.leave")}
        </button>
      </div>
    </div>
  );
}

function SeatRow({ seat, isMe }: { seat: SeatState; isMe: boolean }) {
  const t = useT();
  if (seat.name === null) {
    return <li className="lobby__seat lobby__seat--free">{t("lobby.free")}</li>;
  }
  const status = !seat.connected
    ? t("lobby.disconnected")
    : seat.ready
      ? t("lobby.isReady")
      : seat.deckOk
        ? t("lobby.deckChosen")
        : t("lobby.choosingDeck");
  return (
    <li className="lobby__seat">
      <span className="lobby__seat-name">
        {seat.name}
        {isMe && ` (${t("table.you")})`}
      </span>
      <span className="muted">{status}</span>
    </li>
  );
}
