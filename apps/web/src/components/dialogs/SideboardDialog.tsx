import { useMemo, useState } from "react";
import type { SideboardRequest } from "@forge-table/protocol";
import { sortedPoolIndices } from "../../game/draft.ts";
import { useT } from "../../i18n/I18nContext.tsx";
import { CardStacks } from "../draft/CardStacks.tsx";
import type { DialogProps } from "./RequestDialog.tsx";

/**
 * Between the games of a match (phase 012): move cards between deck and sideboard for the next game.
 * Starts with the deck of the last game. Forge checks the result (e.g. the 40-card minimum) and asks
 * again with an error notice if it does not fit; this dialog only collects the choice.
 */
export function SideboardDialog({ request, onReply }: DialogProps<SideboardRequest>) {
  const t = useT();
  // One list for both: index i < main.length = main deck card, after that the sideboard (as in the reply).
  const all = useMemo(() => [...request.main, ...request.sideboard], [request]);
  const sorted = useMemo(() => sortedPoolIndices(all), [all]);
  const original = () => new Set(request.main.map((_, i) => i));
  const [main, setMain] = useState<ReadonlySet<number>>(original);
  const toggle = (i: number) =>
    setMain((prev) => {
      const next = new Set(prev);
      if (next.has(i)) next.delete(i);
      else next.add(i);
      return next;
    });

  return (
    <>
      <p className="muted">{t("dialog.sideboard.hint")}</p>
      <section aria-label={t("draft.main")}>
        <h3>{t("draft.mainCount", { n: main.size })}</h3>
        <CardStacks pool={all} indices={sorted.filter((i) => main.has(i))} onClick={toggle} />
      </section>
      <section aria-label={t("draft.sideboard")}>
        <h3>{t("draft.sideboardCount", { n: all.length - main.size })}</h3>
        <CardStacks pool={all} indices={sorted.filter((i) => !main.has(i))} onClick={toggle} />
      </section>
      <div className="modal__buttons">
        <button
          type="button"
          className="button button--primary"
          onClick={() => onReply({ kind: "indices", indices: [...main].sort((a, b) => a - b) })}
        >
          {t("dialog.sideboard.submit")}
        </button>
        <button type="button" className="button" onClick={() => setMain(original())}>
          {t("dialog.sideboard.reset")}
        </button>
      </div>
    </>
  );
}
