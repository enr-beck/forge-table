import { useState } from "react";
import type { ClientMessage, PodFormat } from "@forge-table/protocol";
import { useT } from "../../i18n/I18nContext.tsx";
import { TileIcon } from "../TileIcon.tsx";
import { CodeField, isCode } from "./CodeField.tsx";

/** What starts or joins a draft or sealed pod (phase 010, 012). */
export type DraftRequest = Extract<ClientMessage, { type: "createDraft" | "joinDraft" }>;

/** Open a draft or sealed pod, or join a friend's with its invite code. */
export function DraftTile({
  connected,
  name,
  onDraft,
}: {
  connected: boolean;
  name: string;
  onDraft: (message: DraftRequest) => void;
}) {
  const t = useT();
  const [code, setCode] = useState("");
  /** Everything else is chosen in the draft's lobby; null = the gateway's default. */
  const create = (format: PodFormat | null) =>
    onDraft({
      type: "createDraft",
      playerName: name,
      format,
      bestOf: null,
      setCode: null,
      seed: null,
      seats: null,
      setMode: null,
      setCodes: null,
    });
  return (
    <section className="start__tile start__tile--draft">
      <h3 className="start__tile-title">
        <TileIcon kind="draft" />
        {t("start.draft")}
      </h3>
      <p className="muted">{t("start.draftHint")}</p>
      <div className="start__actions">
        <div className="start__join">
          <button type="button" className="button button--primary" disabled={!connected} onClick={() => create(null)}>
            {t("start.createDraft")}
          </button>
          <button type="button" className="button" disabled={!connected} onClick={() => create("sealed")}>
            {t("start.createSealed")}
          </button>
        </div>
        <div className="start__join">
          <CodeField label={t("start.draftCode")} value={code} onChange={setCode} />
          <button
            type="button"
            className="button"
            disabled={!connected || !isCode(code)}
            onClick={() => onDraft({ type: "joinDraft", code: code.trim(), playerName: name })}
          >
            {t("start.joinDraft")}
          </button>
        </div>
      </div>
    </section>
  );
}
