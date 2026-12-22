import { useEffect, useId, useRef, useState } from "react";
import { copyText } from "../game/clipboard.ts";
import type { ClientMessage, SeatState } from "@forge-table/protocol";
import type { DeckCheck, DeckEditorState, RoomInfo } from "../game/reducer.ts";
import { useT } from "../i18n/I18nContext.tsx";
import type { SavedDeck } from "../decks/deckStore.ts";
import { DeckSelect } from "./decks/DeckSelect.tsx";
import { useSettled } from "./decks/useDeckFacts.ts";

/** How long typing must pause before a changed deck is sent to the gateway for its check (phase 047). */
const DECK_SETTLE_MS = 800;

/**
 * The room before the game: invite code to share, who sits where, the deck check from the
 * gateway and the ready button. Nothing is decided here; the gateway starts the game when
 * every seat is ready (2 to 4 seats, phase 050; the creator can fill free seats with the AI). The deck can be changed here (phase 047): picked from the own and sample decks or typed; it
 * goes to the gateway on its own once the text rests, and the gateway's verdict (Forge's rules of the room's mode)
 * shows below it.
 */
export function Lobby({
  room,
  seat,
  deckResult,
  initialDeck,
  savedDecks = [],
  editor,
  connected,
  onSend,
  onSetDeck,
  onReady,
  onFillWithAi,
  onLeave,
}: {
  room: RoomInfo;
  seat: number;
  deckResult: DeckCheck | null;
  initialDeck: string;
  /** The decks saved in this browser, offered with the sample decks. */
  savedDecks?: readonly SavedDeck[];
  /** What the gateway has said about decks so far, for the colours in the deck list. */
  editor: DeckEditorState;
  connected: boolean;
  /** checkDeckFormats, for those colours. */
  onSend: (message: ClientMessage) => void;
  onSetDeck: (deck: string) => void;
  onReady: (ready: boolean) => void;
  /** The host fills every free seat with the AI (phase 047). */
  onFillWithAi: () => void;
  onLeave: () => void;
}) {
  const t = useT();
  const id = useId();
  const [deck, setDeck] = useState(initialDeck);
  const [copied, setCopied] = useState(false);
  // The start page sent initialDeck already; every other text that rests for a moment is sent for the check.
  const settled = useSettled(deck, DECK_SETTLE_MS);
  const sent = useRef(initialDeck);
  useEffect(() => {
    if (settled === sent.current) return;
    sent.current = settled;
    onSetDeck(settled);
  }, [settled, onSetDeck]);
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
      <Spectators names={room.spectators} />

      <div className="field">
        <label className="field__label" htmlFor={`${id}-deck`}>
          {t("start.deck")}
        </label>
        <DeckSelect
          deck={deck}
          saved={savedDecks}
          mode={room.mode}
          editor={editor}
          connected={connected}
          onSend={onSend}
          onPick={setDeck}
        />
        <textarea
          id={`${id}-deck`}
          className="input deck-input"
          rows={10}
          value={deck}
          onChange={(e) => setDeck(e.target.value)}
        />
        {deck !== settled ? (
          <span className="muted" role="status">
            {t("lobby.deckChecking")}
          </span>
        ) : (
          deckResult && (
            <span className={deckResult.ok ? "muted" : "lobby__deck-error"} role={deckResult.ok ? "status" : "alert"}>
              {deckResult.ok
                ? t("lobby.deckOk", { n: deckResult.cardCount })
                : t("lobby.deckBad", { text: deckResult.text ?? "" })}
            </span>
          )
        )}
      </div>

      <div className="lobby__buttons">
        <button
          type="button"
          className="button button--primary"
          disabled={!me?.deckOk}
          aria-pressed={me?.ready ?? false}
          onClick={() => onReady(!(me?.ready ?? false))}
        >
          {me?.ready ? t("lobby.notReady") : t("lobby.ready")}
        </button>
        {seat === 0 && waitingForFriend && (
          <button type="button" className="button" onClick={onFillWithAi}>
            {t("lobby.fillWithAi")}
          </button>
        )}
        <button type="button" className="button" onClick={onLeave}>
          {t("lobby.leave")}
        </button>
      </div>
    </div>
  );
}

export function SeatRow({ seat, isMe }: { seat: SeatState; isMe: boolean }) {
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

/** Who is watching the room (phase 051), so the players know; nothing when nobody is. */
export function Spectators({ names }: { names: readonly string[] }) {
  const t = useT();
  if (names.length === 0) return null;
  return <p className="muted lobby__spectators">{t("watch.spectators", { names: names.join(", ") })}</p>;
}
