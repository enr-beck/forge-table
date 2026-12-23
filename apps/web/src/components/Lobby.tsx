import { useEffect, useId, useRef, useState } from "react";
import { copyText } from "../game/clipboard.ts";
import type { ClientMessage, SeatState } from "@forge-table/protocol";
import type { DeckCheck, DeckEditorState, RoomInfo } from "../game/reducer.ts";
import { useT } from "../i18n/I18nContext.tsx";
import type { SavedDeck } from "../decks/deckStore.ts";
import { DeckLinkField } from "./decks/DeckLinkField.tsx";
import { DeckCommanderLine } from "./decks/Commanders.tsx";
import { DeckSelect } from "./decks/DeckSelect.tsx";
import { PreconBrowser } from "./decks/PreconBrowser.tsx";
import { hasFixedDeck, preconsForMode } from "./decks/modePrecons.ts";
import { usePrecons } from "./decks/usePrecons.ts";
import { useSettled } from "./decks/useDeckFacts.ts";
import { TileIcon } from "./TileIcon.tsx";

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

  const taken = room.seats.filter((s) => s.name !== null).length;

  // Forge's decks of the room's mode, as on the start page: in Commander the deck list holds only your own decks with a
  // Commander section, so without this a player new to the mode had nothing to pick here.
  const { needList, fetchText } = usePrecons(editor, connected, onSend);
  const [browsing, setBrowsing] = useState(false);
  const [preconMissing, setPreconMissing] = useState(false);
  const pickPrecon = (id: string) => {
    setBrowsing(false);
    setPreconMissing(false);
    fetchText(id, (text) => {
      if (text === null) setPreconMissing(true);
      else setDeck(text);
    });
  };

  return (
    <div className="lobby lobby--room">
      {browsing && (
        <PreconBrowser
          precons={preconsForMode(editor.precons, room.mode)}
          formats={editor.formats}
          title={t("precons.titlePlayer")}
          action={t("precons.usePlayer")}
          onPick={(precon) => pickPrecon(precon.id)}
          onClose={() => setBrowsing(false)}
        />
      )}
      <header className="lobby__header">
        <div className="lobby__heading">
          <TileIcon kind="friends" />
          <div>
            <h2 className="lobby__title">{t("lobby.heading")}</h2>
            <p className="lobby__mode">
              <span className="field__label start__caps">{t("mode.label")}</span>{" "}
              <strong>{t(`mode.${room.mode}`)}</strong>
            </p>
          </div>
        </div>
        <div className="lobby__code">
          <span className="field__label start__caps">{t("lobby.code")}</span>
          <strong className="lobby__code-value" aria-label={t("lobby.code")}>
            {room.code}
          </strong>
          <button type="button" className="button" onClick={copy}>
            {copied ? t("lobby.copied") : t("lobby.copy")}
          </button>
        </div>
      </header>

      <section className="lobby__panel">
        <h3 className="lobby__panel-title">
          {t("lobby.seats")}
          <span className="lobby__count">{t("lobby.seatsTaken", { n: taken, total: room.seats.length })}</span>
        </h3>
        {waitingForFriend && <p className="muted">{t("lobby.shareHint")}</p>}
        <ul className="lobby__seats" aria-label={t("lobby.seats")}>
          {room.seats.map((s) => (
            <SeatRow key={s.seat} seat={s} isMe={s.seat === seat} />
          ))}
        </ul>
        <Spectators names={room.spectators} />
        {seat === 0 && waitingForFriend && (
          <div>
            <button type="button" className="button" onClick={onFillWithAi}>
              {t("lobby.fillWithAi")}
            </button>
          </div>
        )}
      </section>

      {hasFixedDeck(room.mode) ? (
        <section className="lobby__panel">
          <h3 className="lobby__panel-title">{t("start.deckHeading")}</h3>
          <p>{t(`mode.${room.mode}Deck`)}</p>
          <p className="muted">{t(`mode.${room.mode}Hint`)}</p>
        </section>
      ) : (
        <section className="lobby__panel">
          <label className="lobby__panel-title" htmlFor={`${id}-deck`}>
            {t("start.deck")}
          </label>
          <div className="start__deck-pick">
            <DeckSelect
              deck={deck}
              saved={savedDecks}
              mode={room.mode}
              editor={editor}
              connected={connected}
              onSend={onSend}
              onPick={setDeck}
            />
            <button
              type="button"
              className="button"
              disabled={!connected}
              onClick={() => {
                needList();
                setBrowsing(true);
              }}
            >
              {t("start.precons")}
            </button>
          </div>
          <DeckCommanderLine text={deck} />
          {preconMissing && <p className="lobby__deck-error">{t("precons.missing")}</p>}
          <DeckLinkField
            editor={editor}
            connected={connected}
            onSend={onSend}
            onDeck={(_name, text) => setDeck(text)}
          />
          <textarea
            id={`${id}-deck`}
            className="input deck-input"
            rows={16}
            value={deck}
            onChange={(e) => setDeck(e.target.value)}
          />
          {deck !== settled ? (
            <span className="muted" role="status">
              {t("lobby.deckChecking")}
            </span>
          ) : (
            deckResult && (
              <span
                className={deckResult.ok ? "lobby__deck-ok" : "lobby__deck-error"}
                role={deckResult.ok ? "status" : "alert"}
              >
                {deckResult.ok
                  ? t("lobby.deckOk", { n: deckResult.cardCount })
                  : t("lobby.deckBad", { text: deckResult.text ?? "" })}
              </span>
            )
          )}
        </section>
      )}

      <div className="lobby__buttons lobby__footer">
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

/** One seat as a small card: a round badge (initial, AI head or empty), the name and a coloured status. */
export function SeatRow({ seat, isMe }: { seat: SeatState; isMe: boolean }) {
  const t = useT();
  if (seat.name === null) {
    return (
      <li className="lobby__seat lobby__seat--free">
        <span className="lobby__avatar" aria-hidden="true" />
        <span>{t("lobby.free")}</span>
      </li>
    );
  }
  const [status, kind] = !seat.connected
    ? [t("lobby.disconnected"), "away"]
    : seat.ready
      ? [t("lobby.isReady"), "ready"]
      : seat.deckOk
        ? [t("lobby.deckChosen"), "deck"]
        : [t("lobby.choosingDeck"), "choosing"];
  return (
    <li className={`lobby__seat lobby__seat--${kind}${isMe ? " lobby__seat--me" : ""}`}>
      <span className="lobby__avatar" aria-hidden="true">
        {seat.kind === "ai" ? <AiHead /> : seat.name.trim().charAt(0).toUpperCase()}
      </span>
      <span className="lobby__seat-name">
        {seat.name}
        {isMe && ` (${t("table.you")})`}
      </span>
      {seat.bracket !== null && (
        <span className="lobby__bracket" title={t("analysis.bracketHint")}>
          {t("analysis.bracketShort", { n: seat.bracket })}
        </span>
      )}
      <span className={`lobby__status lobby__status--${kind}`}>{status}</span>
    </li>
  );
}

function AiHead() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18">
      <rect x="5" y="7" width="14" height="11" rx="2" />
      <path d="M12 7V4" />
      <circle cx="9.5" cy="12" r="1.2" />
      <circle cx="14.5" cy="12" r="1.2" />
    </svg>
  );
}

/** Who is watching the room (phase 051), so the players know; nothing when nobody is. */
export function Spectators({ names }: { names: readonly string[] }) {
  const t = useT();
  if (names.length === 0) return null;
  return <p className="muted lobby__spectators">{t("watch.spectators", { names: names.join(", ") })}</p>;
}
