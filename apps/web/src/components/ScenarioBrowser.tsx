import { useMemo, useState } from "react";
import type { ScenarioInfo } from "@forge-table/protocol";
import { useT, type Translator } from "../i18n/I18nContext.tsx";
import { compareGroups, scenarioName } from "../game/scenarioName.ts";
import { ModalHead } from "./dialogs/ModalHead.tsx";
import { DeckGroup } from "./decks/DeckGroup.tsx";
import { useOpenGroups } from "./decks/useOpenGroups.ts";

/** Heading of a scenario group: a translated name for the groups the docs list, else the file name's word. */
export function scenarioGroupTitle(t: Translator, group: string | null): string {
  if (group === null) return t("scenario.group.other");
  return t.optional(`scenario.group.${group}`, group.charAt(0).toUpperCase() + group.slice(1));
}

/** A scenario's name where no group heading stands above it (guide, start page): "Combat · Ninjutsu fight". */
export function scenarioLabel(t: Translator, name: string): string {
  const { group, title } = scenarioName(name);
  return group === null ? title : `${scenarioGroupTitle(t, group)} · ${title}`;
}

/**
 * The gateway's test scenarios (phase 066, dev.sh --scenarios) in a dialog like the puzzles', opened at the table.
 * The texts are the files' own (English), not translated.
 */
export function ScenarioBrowser({
  scenarios,
  current,
  connected,
  onStart,
  onClose,
}: {
  /** null = the list is still on its way. */
  scenarios: readonly ScenarioInfo[] | null;
  /** Name of the scenario being played, marked in the list; null = none. */
  current: string | null;
  connected: boolean;
  onStart: (name: string) => void;
  onClose: () => void;
}) {
  const t = useT();
  return (
    <div className="modal-backdrop" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal precons" role="dialog" aria-modal="true" aria-labelledby="scenarios-title">
        <ModalHead
          id="scenarios-title"
          title={t("scenario.listTitle")}
          closeLabel={t("scenario.listClose")}
          onClose={onClose}
        />
        <p className="muted small">{t("scenario.listIntro")}</p>
        <ScenarioList scenarios={scenarios} current={current} connected={connected} autoFocus onStart={onStart} />
      </div>
    </div>
  );
}

/**
 * The list itself, in groups by the file name (try-<group>-<topic>): search, open a group, open a row for its steps,
 * start one. In the dialog at the table and, without it, on the
 * start page.
 */
export function ScenarioList({
  scenarios,
  current,
  connected,
  autoFocus = false,
  onStart,
}: {
  /** null = the list is still on its way. */
  scenarios: readonly ScenarioInfo[] | null;
  /** Name of the scenario being played, marked in the list; null = none. */
  current: string | null;
  connected: boolean;
  autoFocus?: boolean;
  onStart: (name: string) => void;
}) {
  const t = useT();
  const [query, setQuery] = useState("");
  const [picked, setPicked] = useState<string | null>(null);
  const matches = useMemo(() => {
    const words = query.toLowerCase().split(/\s+/);
    return (scenarios ?? []).filter((s) => {
      const text = [s.name, scenarioLabel(t, s.name), s.goal, ...s.steps, s.expect ?? ""].join(" ").toLowerCase();
      return words.every((word) => text.includes(word));
    });
  }, [scenarios, query, t]);
  const groups = useMemo(() => {
    const byGroup = new Map<string | null, ScenarioInfo[]>();
    for (const s of matches) {
      const { group } = scenarioName(s.name);
      byGroup.set(group, [...(byGroup.get(group) ?? []), s]);
    }
    return [...byGroup.entries()].sort(([a], [b]) => compareGroups(a, b));
  }, [matches]);
  const { isOpen, toggle } = useOpenGroups(query.trim() !== "" || groups.length === 1);
  const rows = (list: readonly ScenarioInfo[]) => (
    <ul className="decks__list">
      {list.map((s) => (
        <ScenarioRow
          key={s.name}
          scenario={s}
          current={s.name === current}
          open={picked === s.name}
          connected={connected}
          onToggle={() => setPicked(picked === s.name ? null : s.name)}
          onStart={() => onStart(s.name)}
        />
      ))}
    </ul>
  );

  return (
    <>
      <div className="precons__filters">
        <input
          className="input"
          type="search"
          autoFocus={autoFocus}
          aria-label={t("scenario.search")}
          placeholder={t("scenario.searchPlaceholder")}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </div>
      {scenarios === null ? (
        <p className="muted">{t("scenario.loading")}</p>
      ) : (
        <>
          <p className="muted small" aria-live="polite">
            {t("scenario.count", { count: matches.length })}
          </p>
          <div className="choose-scroll">
            {groups.map(([group, list]) => {
              const key = group ?? "";
              return (
                <DeckGroup
                  key={key}
                  title={scenarioGroupTitle(t, group)}
                  count={list.length}
                  open={isOpen(key)}
                  onToggle={() => toggle(key)}
                >
                  {rows(list)}
                </DeckGroup>
              );
            })}
          </div>
        </>
      )}
    </>
  );
}

function ScenarioRow({
  scenario,
  current,
  open,
  connected,
  onToggle,
  onStart,
}: {
  scenario: ScenarioInfo;
  current: boolean;
  open: boolean;
  connected: boolean;
  onToggle: () => void;
  onStart: () => void;
}) {
  const t = useT();
  const hasDetails = scenario.steps.length > 0 || scenario.expect !== null;
  const { title } = scenarioName(scenario.name);
  const text = (
    <>
      <span className="precons__name">
        <strong title={scenario.name}>{title}</strong>
        {current && <span className="muted small">{t("scenario.current")}</span>}
      </span>
      <span className="muted small">{scenario.goal}</span>
    </>
  );
  return (
    <li className={`decks__item precons__item ${open ? "precons__item--picked" : ""}`}>
      <div className="precons__row scenario-row">
        {hasDetails ? (
          <button type="button" className="precons__select" aria-expanded={open} onClick={onToggle}>
            {text}
          </button>
        ) : (
          <div className="precons__select scenario-row__plain">{text}</div>
        )}
        <button
          type="button"
          className="button button--primary button--small"
          aria-label={t("scenario.startNamed", { name: title })}
          disabled={!connected}
          onClick={onStart}
        >
          {t("scenario.start")}
        </button>
      </div>
      {open && hasDetails && (
        <div className="precons__details">
          {scenario.steps.length > 0 && (
            <ol className="scenario-guide__steps">
              {scenario.steps.map((step, i) => (
                <li key={i}>{step}</li>
              ))}
            </ol>
          )}
          {scenario.expect !== null && (
            <p className="precons__description">
              {t("scenario.expect")}: {scenario.expect}
            </p>
          )}
        </div>
      )}
    </li>
  );
}
