import { useState } from "react";
import { useT } from "../../i18n/I18nContext.tsx";
import { TileIcon } from "../TileIcon.tsx";
import { CodeField, isCode } from "./CodeField.tsx";

/** Open a room for friends, or join or watch a friend's room with its invite code. */
export function FriendsTile({
  connected,
  onCreate,
  onJoin,
  onWatch,
}: {
  connected: boolean;
  onCreate: () => void;
  onJoin: (code: string) => void;
  /** Watch a friend's room (phase 051). */
  onWatch: (code: string) => void;
}) {
  const t = useT();
  const [code, setCode] = useState("");
  return (
    <section className="start__tile start__tile--friends">
      <h3 className="start__tile-title">
        <TileIcon kind="friends" />
        {t("start.friends")}
      </h3>
      <p className="muted">{t("start.friendsHint")}</p>
      <div className="start__actions">
        <button type="button" className="button button--primary" disabled={!connected} onClick={onCreate}>
          {t("start.createRoom")}
        </button>
        <div className="start__join">
          <CodeField label={t("start.code")} value={code} onChange={setCode} />
          <button
            type="button"
            className="button"
            disabled={!connected || !isCode(code)}
            onClick={() => onJoin(code.trim())}
          >
            {t("start.join")}
          </button>
          <button
            type="button"
            className="button button--ghost"
            disabled={!connected || !isCode(code)}
            title={t("start.watchHint")}
            onClick={() => onWatch(code.trim())}
          >
            {t("start.watch")}
          </button>
        </div>
      </div>
    </section>
  );
}
