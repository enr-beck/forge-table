import { useT } from "../../i18n/I18nContext.tsx";

/**
 * How to play a sample deck: the plan in one sentence, key cards and tips folded away. The texts are in the
 * language files under `samples.guide.<deck id>.…`; nothing is shown for a deck without them.
 */
export function SampleDeckGuide({ id }: { id: string }) {
  const t = useT();
  const plan = t.optional(`samples.guide.${id}.plan`, "");
  if (plan === "") return null;
  return (
    <div className="deck-guide">
      <p>{plan}</p>
      <details className="deck-why">
        <summary>{t("samples.guide")}</summary>
        <ul className="deck-why__list">
          <li>
            <strong>{t("samples.guideCards")}</strong> {t.optional(`samples.guide.${id}.cards`, "")}
          </li>
          <li>
            <strong>{t("samples.guideTips")}</strong> {t.optional(`samples.guide.${id}.tips`, "")}
          </li>
        </ul>
      </details>
    </div>
  );
}
