import { useState } from "react";
import type { CubeChoice, DraftCube, PodFormat } from "@forge-table/protocol";
import { deleteCube, loadCubes, saveCube, type SavedCube } from "../../decks/cubeStore.ts";
import { useT } from "../../i18n/I18nContext.tsx";

const OWN = "own:";
const FORGE = "forge:";

/** The value of the cube select for the cube the gateway has; "" = none, or an own list not saved here. */
export function cubeValue(cube: DraftCube | null): string {
  if (cube === null) return "";
  if (cube.id !== null) return FORGE + cube.id;
  const saved = loadCubes().find((c) => c.name === cube.name);
  return saved ? OWN + saved.id : "";
}

/** What to send for a value of the cube select; null = keep the gateway's cube. */
export function cubeChoice(value: string): CubeChoice | null {
  if (value.startsWith(FORGE)) return { id: value.slice(FORGE.length), name: null, text: null };
  const saved = loadCubes().find((c) => OWN + c.id === value);
  return saved ? { id: null, name: saved.name, text: saved.text } : null;
}

export interface CubePickerProps {
  /** Value of the select (cubeValue). */
  readonly value: string;
  /** The cube the gateway has now. */
  readonly current: DraftCube | null;
  readonly format: PodFormat;
  /** Forge's cubes; null = not loaded yet. */
  readonly forgeCubes: readonly DraftCube[] | null;
  /** Chooses a cube and applies it at once: only the gateway can tell whether Forge knows every card. */
  readonly onChoose: (value: string) => void;
}

/** The host's choice of a cube in the draft lobby: own lists, pasted and saved right here, or one of Forge's. */
export function CubePicker({ value, current, format, forgeCubes, onChoose }: CubePickerProps) {
  const t = useT();
  const [cubes, setCubes] = useState<readonly SavedCube[]>(loadCubes);
  const [editing, setEditing] = useState<{ id: string | null; name: string; text: string } | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  /** The gateway's cube when the list was saved: the form closes once the gateway has taken the new one. */
  const [savedAt, setSavedAt] = useState<{ readonly cube: DraftCube | null } | null>(null);
  if (savedAt !== null && savedAt.cube !== current) {
    setSavedAt(null);
    setEditing(null);
  }

  const own = cubes.find((c) => OWN + c.id === value);
  /** A deleted cube is no longer in the list; the gateway may still have it. */
  const shown = value.startsWith(OWN) && !own ? "" : value;
  const applied = shown === "" || shown === cubeValue(current);
  const edit = (form: { id: string | null; name: string; text: string }) => {
    setSavedAt(null);
    setConfirmDelete(false);
    setEditing(form);
  };
  const save = () => {
    if (editing === null) return;
    const saved = saveCube({ ...editing, name: editing.name.trim() || t("draft.cubeNew") });
    setCubes(loadCubes());
    setEditing(saved);
    setSavedAt({ cube: current });
    onChoose(OWN + saved.id);
  };

  return (
    <>
      <div className="field">
        <label className="field">
          <span className="field__label">{t("draft.cube")}</span>
          <select
            className="input"
            value={shown}
            onChange={(e) => {
              setEditing(null);
              setConfirmDelete(false);
              onChoose(e.target.value);
            }}
          >
            {shown === "" && (
              <option value="" disabled={current === null}>
                {current?.name ?? t("draft.cubeChoose")}
              </option>
            )}
            {cubes.length > 0 && (
              <optgroup label={t("draft.cubesOwn")}>
                {cubes.map((c) => (
                  <option key={c.id} value={OWN + c.id}>
                    {c.name}
                  </option>
                ))}
              </optgroup>
            )}
            {forgeCubes !== null && (
              <optgroup label={t("draft.cubesForge")}>
                {forgeCubes.map((c) => (
                  <option key={c.id} value={FORGE + (c.id ?? "")}>
                    {t("draft.cubeOption", { name: c.name, cards: c.cards })}
                  </option>
                ))}
              </optgroup>
            )}
          </select>
        </label>
        {!applied ? (
          <span className="muted">{t("draft.cubeNotApplied")}</span>
        ) : (
          current !== null && <CubeFacts cube={current} format={format} />
        )}
        <div className="draft-lobby__cube-buttons">
          <button type="button" className="button button--small" onClick={() => edit({ id: null, name: "", text: "" })}>
            {t("draft.cubePaste")}
          </button>
          {own && (
            <>
              <button type="button" className="button button--small" onClick={() => edit(own)}>
                {t("decks.edit")}
              </button>
              <button
                type="button"
                className={`button button--small ${confirmDelete ? "button--danger" : ""}`}
                onClick={() => {
                  if (!confirmDelete) {
                    setConfirmDelete(true);
                    return;
                  }
                  deleteCube(own.id);
                  setCubes(loadCubes());
                  setConfirmDelete(false);
                  setEditing(null);
                }}
              >
                {t(confirmDelete ? "decks.deleteConfirm" : "decks.delete")}
              </button>
            </>
          )}
        </div>
      </div>
      {editing !== null && (
        <div className="field draft-lobby__wide">
          <label className="field">
            <span className="field__label">{t("draft.cubeName")}</span>
            <input
              className="input"
              value={editing.name}
              maxLength={60}
              onChange={(e) => edit({ ...editing, name: e.target.value })}
            />
          </label>
          <label className="field">
            <span className="field__label">{t("draft.cubeList")}</span>
            <textarea
              className="input deck-input"
              rows={10}
              spellCheck={false}
              placeholder={"Lightning Bolt\nCounterspell\n…"}
              value={editing.text}
              onChange={(e) => edit({ ...editing, text: e.target.value })}
            />
          </label>
          <span className="muted">{t("draft.cubeListHint")}</span>
          <div className="lobby__buttons">
            <button
              type="button"
              className="button button--primary"
              disabled={editing.text.trim() === ""}
              onClick={save}
            >
              {t("draft.cubeSave")}
            </button>
            <button type="button" className="button" onClick={() => setEditing(null)}>
              {t("draft.cubeCancel")}
            </button>
          </div>
        </div>
      )}
    </>
  );
}

/** How many seats the cube is enough for, as the gateway says. */
export function cubeSeats(cube: DraftCube, format: PodFormat): number {
  return format === "sealed" ? cube.sealedSeats : cube.draftSeats;
}

/** Number of cards, for how many seats they are enough, and what is not dealt. */
export function CubeFacts({ cube, format }: { cube: DraftCube; format: PodFormat }) {
  const t = useT();
  const seats = cubeSeats(cube, format);
  return (
    <>
      <span className="muted">
        {seats < 2
          ? t("draft.cubeTooSmall", { cards: cube.cards })
          : t("draft.cubeFacts", { cards: cube.cards, seats })}
      </span>
      {cube.leftOut.length > 0 && (
        <span className="muted">{t("draft.cubeLeftOut", { names: cube.leftOut.join(", ") })}</span>
      )}
    </>
  );
}
