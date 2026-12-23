import type { ScenarioInfo } from "@forge-table/protocol";
import { useT } from "../i18n/I18nContext.tsx";
import { useDraggablePanel } from "./useDraggablePanel.ts";
import { scenarioLabel } from "./ScenarioBrowser.tsx";

/**
 * What a test scenario is for (phase 059, dev.sh --scenario): goal, steps and expectation from the comment lines of
 * its start-state file, in a small panel over the table. The text is the file's own (English), not translated,
 * so its headings are English in de.json too.
 */
export function ScenarioGuide({
  scenario,
  onClose,
  onChoose,
}: {
  scenario: ScenarioInfo;
  onClose: () => void;
  /** Opens the list of scenarios (phase 066); missing = the gateway offers none. */
  onChoose?: () => void;
}) {
  const t = useT();
  const panel = useDraggablePanel("guide");
  return (
    <aside
      className="scenario-guide"
      aria-label={t("scenario.title", { name: scenarioLabel(t, scenario.name) })}
      {...panel.panelProps}
    >
      <header className="scenario-guide__head panel-handle" title={t("panel.moveHint")} {...panel.handleProps}>
        <h2 className="scenario-guide__title">{t("scenario.title", { name: scenarioLabel(t, scenario.name) })}</h2>
        <button
          type="button"
          className="button button--ghost button--icon"
          aria-label={t("scenario.close")}
          title={t("scenario.close")}
          onClick={onClose}
        >
          <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
            <path d="M6 6l12 12M18 6L6 18" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
          </svg>
        </button>
      </header>
      {scenario.goal !== "" && <p className="scenario-guide__goal">{scenario.goal}</p>}
      {scenario.steps.length > 0 && (
        <>
          <h3 className="scenario-guide__label">{t("scenario.steps")}</h3>
          <ol className="scenario-guide__steps">
            {scenario.steps.map((step, i) => (
              <li key={i}>{step}</li>
            ))}
          </ol>
        </>
      )}
      {scenario.expect !== null && (
        <>
          <h3 className="scenario-guide__label">{t("scenario.expect")}</h3>
          <p className="scenario-guide__expect">{scenario.expect}</p>
        </>
      )}
      {onChoose && (
        <button type="button" className="button button--small scenario-guide__other" onClick={onChoose}>
          {t("scenario.chooseOther")}
        </button>
      )}
    </aside>
  );
}
