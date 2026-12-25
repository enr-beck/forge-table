import type { CurveStep, DeckBracket, ManaLetter } from "@forge-table/protocol";
import type { DeckFacts } from "../../game/reducer.ts";
import { bracketSections } from "../../decks/deckBracket.ts";
import { useT } from "../../i18n/I18nContext.tsx";
import { ManaCost } from "../ManaCost.tsx";

const LETTERS: readonly ManaLetter[] = ["W", "U", "B", "R", "G", "C"];

/**
 * Forge's numbers about a deck (phase 075): Commander bracket with its reasons, mana curve, coloured symbols against the
 * lands that make each colour, and cards the deck cannot pay for. Display only: every number and reason is Forge's.
 */
export function DeckAnalysisView({ facts }: { facts: DeckFacts | undefined }) {
  const t = useT();
  const analysis = facts?.analysis ?? null;
  if (facts === undefined) return <p className="muted">{t("decks.checking")}</p>;
  if (analysis === null || analysis.cards === 0) return <p className="muted">{t("analysis.none")}</p>;
  const colors = LETTERS.filter((c) => analysis.manaSymbols[c] > 0 || analysis.landSources[c] > 0);
  return (
    <div className="deck-analysis">
      {facts.bracket !== null && <Bracket bracket={facts.bracket} />}
      <section>
        <h3 className="deck-analysis__title">{t("analysis.curve")}</h3>
        <Curve curve={analysis.curve} />
        <p className="muted small">
          {t("analysis.summary", { n: analysis.averageManaValue, lands: analysis.lands, cards: analysis.cards })}
        </p>
      </section>
      <section>
        <h3 className="deck-analysis__title">{t("analysis.colors")}</h3>
        <table className="deck-analysis__colors">
          <thead>
            <tr>
              <th scope="col">{t("analysis.color")}</th>
              <th scope="col">{t("analysis.symbols")}</th>
              <th scope="col">{t("analysis.sources")}</th>
            </tr>
          </thead>
          <tbody>
            {colors.map((c) => (
              <tr key={c}>
                <th scope="row">
                  <ManaCost cost={`{${c}}`} />
                </th>
                <td>{analysis.manaSymbols[c]}</td>
                <td>{analysis.landSources[c]}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {analysis.uncastable.length > 0 && (
          <p className="deck-analysis__warning">
            {t("analysis.uncastable", { names: analysis.uncastable.join(", ") })}
          </p>
        )}
        {/* Points are for Canadian Highlander, a format without a commander. */}
        {analysis.points !== null && facts.bracket === null && (
          <p className="deck-analysis__points small">{analysis.points}</p>
        )}
      </section>
    </div>
  );
}

/** Cards per mana value as columns: permanents below, instants and sorceries on top. */
function Curve({ curve }: { curve: readonly CurveStep[] }) {
  const t = useT();
  const most = Math.max(1, ...curve.map((s) => s.permanents + s.spells));
  const height = (n: number) => ({ height: `${(n / most) * 100}%` });
  return (
    <>
      <ol className="mana-curve">
        {curve.map((step, i) => {
          const value = i === curve.length - 1 ? `${i}+` : `${i}`;
          const label = t("analysis.step", { value, permanents: step.permanents, spells: step.spells });
          return (
            <li key={i} className="mana-curve__step" title={label} aria-label={label}>
              <span className="mana-curve__column" aria-hidden="true">
                <span className="mana-curve__count">{step.permanents + step.spells || ""}</span>
                {step.spells > 0 && (
                  <span className="mana-curve__bar mana-curve__bar--spells" style={height(step.spells)} />
                )}
                {step.permanents > 0 && <span className="mana-curve__bar" style={height(step.permanents)} />}
              </span>
              <span className="mana-curve__value" aria-hidden="true">
                {value}
              </span>
            </li>
          );
        })}
      </ol>
      <p className="mana-curve__legend small" aria-hidden="true">
        <span className="mana-curve__key" /> {t("analysis.permanents")}
        <span className="mana-curve__key mana-curve__key--spells" /> {t("analysis.spells")}
      </p>
    </>
  );
}

function Bracket({ bracket }: { bracket: DeckBracket }) {
  const t = useT();
  const sections = bracketSections(bracket.explanation);
  return (
    <section>
      <h3 className="deck-analysis__title">{t("analysis.bracket")}</h3>
      <p className="deck-bracket">
        <span className="deck-bracket__number">{t("analysis.bracketNumber", { n: bracket.bracket })}</span>{" "}
        <span className="muted small">{t("analysis.bracketHint")}</span>
      </p>
      {sections.length > 0 && (
        <dl className="deck-bracket__reasons small">
          {sections.map(({ title, entries }) => (
            <div key={title}>
              <dt>{title}</dt>
              {entries.map((entry, i) => (
                <dd key={i}>{entry}</dd>
              ))}
            </div>
          ))}
        </dl>
      )}
    </section>
  );
}
