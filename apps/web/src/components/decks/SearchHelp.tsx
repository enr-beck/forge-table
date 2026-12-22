import { useT } from "../../i18n/I18nContext.tsx";

/** Forge's search shortcuts (phase 070): what is explained, and examples to click. What they find is up to Forge. */
const SHORTCUTS = [
  { key: "color", examples: ["c=b", "c:wu", "c:m", "c:c"] },
  { key: "mana", examples: ["m:1", "mv<=3"] },
  { key: "type", examples: ["t:goblin", "t:instant"] },
  { key: "text", examples: ["o:draw", 'o:"draw a card"'] },
  { key: "keyword", examples: ["kw:flying", 'kw:"first strike"'] },
  { key: "stats", examples: ["pow>=4", "tou<2", "loy=4"] },
  { key: "rarity", examples: ["r:mythic", "r>=rare"] },
  { key: "set", examples: ["s:fdn"] },
  { key: "combine", examples: ["t:elf or t:goblin", "-c:r"] },
] as const;

/** The list of search shortcuts below the search field; a click on an example adds it to the search. */
export function SearchHelp({ id, onExample }: { id: string; onExample: (example: string) => void }) {
  const t = useT();
  return (
    <div id={id} className="search-help">
      <p className="search-help__intro">{t("decks.searchHelp.intro")}</p>
      <dl className="search-help__list">
        {SHORTCUTS.map(({ key, examples }) => (
          <div key={key} className="search-help__row">
            <dt>{t(`decks.searchHelp.${key}`)}</dt>
            <dd>
              {examples.map((example) => (
                <button
                  key={example}
                  type="button"
                  className="search-help__example"
                  title={t("decks.searchHelp.add", { example })}
                  onClick={() => onExample(example)}
                >
                  {example}
                </button>
              ))}
            </dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
