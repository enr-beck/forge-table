import { useT } from "../i18n/I18nContext.tsx";
import type { NoticeKind } from "../game/notices.ts";

/** A short banner in the middle of the table (phase 047); GameTable decides when it comes and goes. */
export function TurnNotice({ kind, detail }: { kind: NoticeKind; detail: string | null }) {
  const t = useT();
  return (
    <div className={`turn-notice turn-notice--${kind}`} role="status">
      <strong className="turn-notice__title">{t(`notice.${kind}`)}</strong>
      {detail && <span className="turn-notice__detail">{detail}</span>}
    </div>
  );
}
