import type { DeckFacts } from "../../game/reducer.ts";
import { colorSymbols } from "../../decks/precons.ts";
import { useT } from "../../i18n/I18nContext.tsx";
import { ManaCost } from "../ManaCost.tsx";

/** Forge's colours of a deck as mana symbols, or "colourless" (phases 035/038). */
export function DeckColors({ colors }: { colors: string }) {
  const t = useT();
  return colors === "" ? (
    <span className="muted small">{t("precons.colorless")}</span>
  ) : (
    <span className="deck-colors" title={t("decks.colors")}>
      <ManaCost cost={colorSymbols(colors)} />
    </span>
  );
}

/** The formats Forge finds the deck legal in as chips; the deck's own format (set in the editor) stands out. */
export function LegalFormats({ legal, target }: { legal: readonly string[]; target: string | null }) {
  const t = useT();
  const targetMissing = target !== null && !legal.includes(target);
  if (legal.length === 0 && !targetMissing) {
    return <span className="muted small">{t("decks.legalNowhere")}</span>;
  }
  return (
    <ul className="deck-chips" aria-label={t("decks.legalIn")}>
      {legal.map((f) => (
        <li
          key={f}
          className={f === target ? "deck-chip deck-chip--target" : "deck-chip"}
          title={f === target ? t("decks.targetLegal", { format: f }) : undefined}
        >
          {f}
        </li>
      ))}
      {targetMissing && (
        <li className="deck-chip deck-chip--target-illegal" title={t("decks.notLegal", { format: target })}>
          {t("decks.notLegalShort", { format: target })}
        </li>
      )}
    </ul>
  );
}

/**
 * Forge's problem text as a heading and the cards it names: "The following cards are not legal:\n\nA\nB" →
 * { head: "The following cards are not legal:", cards: ["A", "B"] }. Layout only; the words stay Forge's.
 */
export function splitProblem(problem: string): { head: string; cards: string[] } {
  const lines = problem
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line !== "");
  return { head: lines[0] ?? "", cards: lines.slice(1) };
}

/**
 * Why the deck is not legal in the other formats (phase 038), folded away: cards Forge does not know and problems
 * that fail every format first, then Forge's reason per format, the deck's own format first. Nothing when the deck
 * is legal everywhere.
 */
export function WhyNotLegal({ facts, target }: { facts: DeckFacts; target: string | null }) {
  const t = useT();
  const perFormat = [...facts.formatProblems].sort(
    (a, b) => Number(b.format === target) - Number(a.format === target),
  );
  if (facts.unknownCards.length === 0 && facts.problems.length === 0 && perFormat.length === 0) return null;
  return (
    <details className="deck-why">
      <summary>{t(facts.formats.length === 0 ? "decks.whyNowhere" : "decks.whyNot")}</summary>
      <ul className="deck-why__list">
        {facts.unknownCards.length > 0 && (
          <li>
            <strong>{t("decks.whyAll")}</strong> {t("decks.unknownCards", { names: facts.unknownCards.join(", ") })}
          </li>
        )}
        {facts.problems.map((p) => (
          <li key={p}>
            <strong>{t("decks.whyAll")}</strong> {p}
          </li>
        ))}
        {perFormat.map(({ format, problem }) => {
          const { head, cards } = splitProblem(problem);
          return (
            <li key={format}>
              <strong>{format}:</strong> {head}
              {cards.length > 0 && <span className="deck-why__cards"> {cards.join(", ")}</span>}
            </li>
          );
        })}
      </ul>
    </details>
  );
}
