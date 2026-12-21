import type { RoomInfo } from "../game/reducer.ts";
import { useT } from "../i18n/I18nContext.tsx";
import { SeatRow, Spectators } from "./Lobby.tsx";

/**
 * Watching a room while no game is shown (phase 051): before the game starts, or after it. The table appears by
 * itself when the gateway sends the game.
 */
export function WatchingRoom({ code, room, onLeave }: { code: string; room: RoomInfo | null; onLeave: () => void }) {
  const t = useT();
  return (
    <div className="lobby">
      <h2>{t("watch.heading", { code })}</h2>
      {room && (
        <>
          <p className="lobby__mode">
            <span className="field__label">{t("mode.label")}</span> <strong>{t(`mode.${room.mode}`)}</strong>
          </p>
          <ul className="lobby__seats" aria-label={t("lobby.seats")}>
            {room.seats.map((s) => (
              <SeatRow key={s.seat} seat={s} isMe={false} />
            ))}
          </ul>
          <Spectators names={room.spectators} />
        </>
      )}
      <p className="muted" role="status">
        {room?.phase === "finished" ? t("watch.finished") : t("watch.waiting")}
      </p>
      <div className="lobby__buttons">
        <button type="button" className="button" onClick={onLeave}>
          {t("watch.leave")}
        </button>
      </div>
    </div>
  );
}
