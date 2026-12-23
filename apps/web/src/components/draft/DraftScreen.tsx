import { useEffect, useState } from "react";
import { copyText } from "../../game/clipboard.ts";
import type {
  ClientMessage,
  DraftCard,
  DraftSeatState,
  DraftSet,
  DraftSetMode,
  PodFormat,
} from "@forge-table/protocol";
import { DRAFT_SET_MODES, POD_FORMATS } from "@forge-table/protocol";
import type { DeckCheck, DraftInfo, DraftSources, DraftState } from "../../game/reducer.ts";
import { draftCardState, packOrder, poolOrder, secondsLeft } from "../../game/draft.ts";
import { useT } from "../../i18n/I18nContext.tsx";
import { Card } from "../Card.tsx";
import { CubeFacts, CubePicker, cubeChoice, cubeSeats, cubeValue } from "./CubePicker.tsx";
import { CardStacks } from "./CardStacks.tsx";
import { DeckBuilder } from "./DeckBuilder.tsx";
import { PickTipBadge, RatingBadge, RatingSortSwitch, useDraftRatings } from "./DraftRatings.tsx";

export interface DraftScreenProps {
  readonly draft: DraftState;
  readonly sets: DraftSources | null;
  readonly deckResult: DeckCheck | null;
  readonly onSend: (message: ClientMessage) => void;
  readonly onLeave: () => void;
}

/**
 * The draft from lobby to deck building (phase 010). Shows only what the gateway sends: your own pack
 * and pool, counts for everyone else. Picks, decks and pairings are checked by the gateway and Forge.
 */
export function DraftScreen({ draft, sets, deckResult, onSend, onLeave }: DraftScreenProps) {
  const t = useT();
  const info = draft.info;
  if (!info) return <p className="muted">{t("draft.loading")}</p>;
  switch (info.phase) {
    case "lobby":
      return <DraftLobby info={info} seat={draft.seat} sets={sets} onSend={onSend} onLeave={onLeave} />;
    case "drafting":
      return <DraftPicking draft={draft} info={info} onSend={onSend} onLeave={onLeave} />;
    case "building":
      return <DeckBuilder draft={draft} info={info} deckResult={deckResult} onSend={onSend} onLeave={onLeave} />;
  }
}

/** A value with a copy button (invite code, seed). */
export function CopyValue({ label, value }: { label: string; value: string }) {
  const t = useT();
  const [copied, setCopied] = useState(false);
  const copy = () => {
    void copyText(value).then(setCopied);
  };
  return (
    <div className="copy-value">
      <span className="field__label">{label}</span>
      <strong className="copy-value__value" aria-label={label}>
        {value}
      </strong>
      <button type="button" className="button" onClick={copy}>
        {copied ? t("lobby.copied") : t("draft.copy")}
      </button>
    </div>
  );
}

// ---------------------------------------------------------------- lobby

function DraftLobby({
  info,
  seat,
  sets,
  onSend,
  onLeave,
}: {
  info: DraftInfo;
  seat: number;
  sets: DraftScreenProps["sets"];
  onSend: (message: ClientMessage) => void;
  onLeave: () => void;
}) {
  const t = useT();
  const isHost = info.host === seat;
  // With a cube the gateway names no sets: the fields then start with the default set again.
  const setCodeOf = () => info.setCode || (sets?.defaultSet ?? "");
  const roundSetsOf = () => (info.sets.length > 0 ? info.sets.map((s) => s.code) : [0, 1, 2].map(setCodeOf));
  const [setCode, setSetCode] = useState(setCodeOf);
  const [setMode, setSetMode] = useState<DraftSetMode>(info.setMode);
  const [roundSets, setRoundSets] = useState<readonly string[]>(roundSetsOf);
  /** "" = random sets from all sets. */
  const [theme, setTheme] = useState(info.theme ?? "");
  const [cube, setCube] = useState(() => cubeValue(info.cube));
  /** "" = random; the gateway tells the host only a seed they typed. */
  const [seed, setSeed] = useState(info.seed ?? "");
  const [format, setFormat] = useState<PodFormat>(info.format);
  const [bestOf, setBestOf] = useState(info.bestOf);

  useEffect(() => {
    if (sets === null) onSend({ type: "getDraftSets" });
  }, [sets, onSend]);
  // The gateway's values win (e.g. after the host applied them, or for everyone else): taken over while
  // rendering, as soon as one of them has changed.
  const fromGateway = JSON.stringify([
    info.sets,
    info.cube,
    info.setMode,
    info.theme,
    info.seed,
    info.format,
    info.bestOf,
  ]);
  const [shown, setShown] = useState(fromGateway);
  if (shown !== fromGateway) {
    setShown(fromGateway);
    if (info.cube === null) {
      setSetCode(setCodeOf());
      setRoundSets(roundSetsOf());
    } else {
      // An own cube with the same name may be another version: keep the choice made here.
      const now = cubeValue(info.cube);
      if (now !== "") setCube(now);
    }
    setSetMode(info.setMode);
    setTheme(info.theme ?? "");
    setSeed(info.seed ?? "");
    setFormat(info.format);
    setBestOf(info.bestOf);
  }

  const taken = info.seats.filter((s) => s.name !== null).length;
  /** With the seed in the field. An empty field keeps a random seed, and draws one if the host has deleted a typed one. */
  const apply = (chosenCube = cube, chosenTheme = theme) =>
    configure(seed === "" ? null : seed, seed === "" && info.seed === null, chosenCube, chosenTheme);
  const applyRandomSeed = () => {
    setSeed("");
    configure(null, false, cube, theme);
  };
  const configure = (newSeed: string | null, keepSeed: boolean, chosenCube: string, chosenTheme: string) =>
    onSend({
      type: "configureDraft",
      format,
      bestOf,
      setCode,
      seed: newSeed,
      seats: info.seats.length,
      setMode,
      setCodes: setMode === "perRound" ? roundSets : null,
      cube: setMode === "cube" ? cubeChoice(chosenCube) : null,
      theme: setMode === "random" && chosenTheme !== "" ? chosenTheme : null,
      keepSeed,
    });
  /** Applies at once: only the seats change, everything else stays as last applied (edits not applied yet are kept). */
  const setSeats = (seats: number) =>
    onSend({
      type: "configureDraft",
      format: info.format,
      bestOf: info.bestOf,
      setCode: info.setCode,
      seed: null,
      seats,
      setMode: info.setMode,
      setCodes: info.setMode === "perRound" ? info.sets.map((s) => s.code) : null,
      cube: null, // the gateway keeps its cube
      theme: info.theme,
      keepSeed: true,
    });
  const cubeMissing = setMode === "cube" && cube === "" && info.cube === null;
  /** Seats the cube is enough for, null = no cube or enough. The gateway refuses the start as well. */
  const tooManySeats =
    info.cube !== null && cubeSeats(info.cube, info.format) < info.seats.length
      ? cubeSeats(info.cube, info.format)
      : null;
  const setOptions = (sets?.sets ?? info.sets).filter(
    (s, i, all) => all.findIndex((other) => other.code === s.code) === i,
  );
  const setSelect = (value: string, onChange: (code: string) => void, label?: string) => (
    <select className="input" value={value} aria-label={label} onChange={(e) => onChange(e.target.value)}>
      {setOptions.map((s) => (
        <option key={s.code} value={s.code}>
          {s.name} ({s.code})
        </option>
      ))}
    </select>
  );

  return (
    <div className="draft draft-lobby">
      <h2>{t(`draft.lobbyHeading.${info.format}`)}</h2>
      <section className="draft-lobby__players">
        <CopyValue label={t("lobby.code")} value={info.code} />
        <p className="muted">{t("draft.shareHint")}</p>
        {isHost && (
          <label className="field field--inline">
            <span className="field__label">{t("draft.seats")}</span>
            <select className="input" value={info.seats.length} onChange={(e) => setSeats(Number(e.target.value))}>
              {[2, 3, 4, 5, 6, 7, 8]
                .filter((n) => n >= taken)
                .map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
            </select>
          </label>
        )}
        <ul className="lobby__seats" aria-label={t("lobby.seats")}>
          {info.seats.map((s) => (
            <li key={s.seat} className={`lobby__seat ${s.name === null ? "lobby__seat--free" : ""}`}>
              <span className="lobby__seat-name">
                {s.name ?? t("draft.freeSeat")}
                {s.seat === seat && ` (${t("table.you")})`}
                {s.seat === info.host && ` · ${t("draft.host")}`}
              </span>
              {s.name !== null && !s.connected && <span className="muted">{t("lobby.disconnected")}</span>}
            </li>
          ))}
        </ul>
      </section>

      <section className="draft-lobby__settings">
        {isHost ? (
          <div className="draft-lobby__fields">
            <label className="field">
              <span className="field__label">{t("draft.format")}</span>
              <select className="input" value={format} onChange={(e) => setFormat(e.target.value as PodFormat)}>
                {POD_FORMATS.map((f) => (
                  <option key={f} value={f}>
                    {t(`draft.format.${f}`)}
                  </option>
                ))}
              </select>
              <span className="muted">{t(`draft.formatHint.${format}`)}</span>
            </label>
            <label className="field">
              <span className="field__label">{t("draft.bestOf")}</span>
              <select className="input" value={bestOf} onChange={(e) => setBestOf(Number(e.target.value))}>
                {[1, 3].map((n) => (
                  <option key={n} value={n}>
                    {t(n === 1 ? "draft.bestOf.1" : "draft.bestOf.3")}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              <span className="field__label">{t("draft.setMode")}</span>
              <select className="input" value={setMode} onChange={(e) => setSetMode(e.target.value as DraftSetMode)}>
                {DRAFT_SET_MODES.map((m) => (
                  <option key={m} value={m}>
                    {t(`draft.setMode.${m}`)}
                  </option>
                ))}
              </select>
              <span className="muted">{t(`draft.setModeHint.${setMode}`)}</span>
            </label>
            {setMode === "one" && (
              <label className="field">
                <span className="field__label">{t("draft.set")}</span>
                {setSelect(setCode, setSetCode)}
              </label>
            )}
            {setMode === "perRound" &&
              roundSets.map((code, round) => (
                <label className="field" key={round}>
                  <span className="field__label">{t("draft.roundSet", { round: round + 1 })}</span>
                  {setSelect(code, (c) => setRoundSets(roundSets.map((old, i) => (i === round ? c : old))))}
                </label>
              ))}
            {setMode === "cube" && (
              <CubePicker
                value={cube}
                current={info.cube}
                format={format}
                forgeCubes={sets?.cubes ?? null}
                onChoose={(value) => {
                  setCube(value);
                  apply(value);
                }}
              />
            )}
            {setMode === "random" && (
              <label className="field">
                <span className="field__label">{t("draft.theme")}</span>
                <select
                  className="input"
                  value={theme}
                  onChange={(e) => {
                    setTheme(e.target.value);
                    apply(cube, e.target.value); // draws at once, so the sets below fit the theme
                  }}
                >
                  <option value="">
                    {sets === null
                      ? t("draft.theme.all")
                      : t("draft.theme.option", { name: t("draft.theme.all"), count: sets.sets.length })}
                  </option>
                  {(sets?.themes ?? []).map((th) => (
                    <option key={th.id} value={th.id}>
                      {t("draft.theme.option", { name: t.optional(`draft.theme.${th.id}`, th.name), count: th.sets })}
                    </option>
                  ))}
                </select>
              </label>
            )}
            {setMode === "random" && (
              <div className="field">
                <span className="field__label">{t("draft.drawnSets")}</span>
                {info.setMode === "random" ? (
                  <DrawnSets sets={info.sets} />
                ) : (
                  <span className="muted">{t("draft.drawnSetsAfterApply")}</span>
                )}
                <div>
                  <button type="button" className="button" onClick={applyRandomSeed}>
                    {t("draft.drawAgain")}
                  </button>
                </div>
              </div>
            )}
            <label className="field draft-lobby__wide">
              <span className="field__label">{t("draft.seed")}</span>
              <input
                className="input draft-lobby__seed"
                value={seed}
                placeholder={t("draft.seedRandom")}
                maxLength={16}
                spellCheck={false}
                onChange={(e) => setSeed(e.target.value.toUpperCase())}
              />
              <span className="muted">{t("draft.seedHint")}</span>
            </label>
            <div className="lobby__buttons draft-lobby__wide">
              <button type="button" className="button" disabled={cubeMissing} onClick={() => apply()}>
                {t("draft.apply")}
              </button>
              <button type="button" className="button" disabled={cubeMissing} onClick={applyRandomSeed}>
                {t("draft.newSeed")}
              </button>
            </div>
          </div>
        ) : (
          <>
            <p>
              {t(info.cube === null ? "draft.settings" : "draft.settingsCube", {
                format: t(`draft.format.${info.format}`),
                bestOf: t(info.bestOf === 1 ? "draft.bestOf.1" : "draft.bestOf.3"),
                set: info.setName,
                seats: info.seats.length,
              })}
            </p>
            {info.cube !== null && <CubeFacts cube={info.cube} format={info.format} />}
          </>
        )}
        {isHost && info.seed !== null && <CopyValue label={t("draft.seed")} value={info.seed} />}
        {isHost && info.seed === null && (
          <div className="copy-value">
            <span className="field__label">{t("draft.seed")}</span>
            <strong>{t("draft.seedRandom")}</strong>
          </div>
        )}
      </section>

      <div className="lobby__buttons">
        {isHost && (
          <button
            type="button"
            className="button button--primary"
            disabled={tooManySeats !== null}
            onClick={() => onSend({ type: "startDraft" })}
          >
            {t("draft.start")}
          </button>
        )}
        {!isHost && <span className="muted">{t("draft.waitForHost")}</span>}
        <button type="button" className="button" onClick={onLeave}>
          {t("draft.leave")}
        </button>
        {tooManySeats !== null && (
          <span className="modal__error">
            {tooManySeats < 2
              ? t("draft.cubeNeverEnough", { cards: info.cube?.cards ?? 0 })
              : t("draft.cubeTooManySeats", { seats: tooManySeats, chosen: info.seats.length })}
          </span>
        )}
      </div>
    </div>
  );
}

/** The set of each pack round, as a numbered list. */
function DrawnSets({ sets }: { sets: readonly DraftSet[] }) {
  const t = useT();
  return (
    <ol className="draft-lobby__sets" aria-label={t("draft.drawnSets")}>
      {sets.map((s, round) => (
        <li key={round}>
          {s.name} ({s.code})
        </li>
      ))}
    </ol>
  );
}

// ---------------------------------------------------------------- picking

function DraftPicking({
  draft,
  info,
  onSend,
  onLeave,
}: {
  draft: DraftState;
  info: DraftInfo;
  onSend: (message: ClientMessage) => void;
  onLeave: () => void;
}) {
  const t = useT();
  const ratings = useDraftRatings();
  const pack = draft.pack;
  // One click per pack: the next click is possible once the gateway sent the next pack.
  const [pickedStep, setPickedStep] = useState<number | null>(null);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (pack?.secondsLeft === null || pack === null) return;
    const id = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(id);
  }, [pack]);

  const me = info.seats.find((s) => s.seat === draft.seat);
  const hostAway = !info.seats.find((s) => s.seat === info.host)?.connected;
  const canHandOver = info.host === draft.seat || hostAway;
  const waitingFor = info.seats.filter((s) => s.picking && s.seat !== draft.seat).map((s) => s.name ?? "");
  const left = pack ? secondsLeft(pack, now) : null;
  const canPick = pack !== null && pack.cards.length > 0 && pickedStep !== pack.step && (me?.picking ?? false);

  return (
    <div className="draft draft-picking">
      <div className="draft__header">
        <h2>{t("draft.packPick", { round: info.round, rounds: info.rounds, pick: info.pick })}</h2>
        <span className="muted">{info.sets[info.round - 1]?.name ?? info.setName}</span>
        {left !== null && canPick && (
          <span className={`draft__timer ${left <= 10 ? "draft__timer--low" : ""}`} role="timer">
            {t("draft.timer", { n: left })}
          </span>
        )}
      </div>

      <SeatsBar
        info={info}
        mySeat={draft.seat}
        canHandOver={canHandOver}
        onHandOver={(seat) => onSend({ type: "handToAi", seat })}
      />

      <section aria-label={t("draft.pack")}>
        {canPick ? (
          <>
            <p className="muted">{t("draft.pickHint")}</p>
            <RatingSortSwitch />
            <div className="draft__cards">
              {packOrder(pack.cards, ratings.sortByRating).map((i) => {
                const card = pack.cards[i];
                return card ? (
                  <div key={`${pack.step}-${i}`} className="draft__card">
                    <Card
                      card={draftCardState(card, i)}
                      printed
                      onClick={() => {
                        setPickedStep(pack.step);
                        onSend({ type: "draftPick", step: pack.step, index: i });
                      }}
                    />
                    <RatingBadge card={card} />
                    <PickTipBadge rank={pack.topPicks.indexOf(i) + 1} />
                  </div>
                ) : null;
              })}
            </div>
          </>
        ) : (
          <p className="draft__waiting" role="status">
            {me?.auto ? t("draft.aiPicksForYou") : t("draft.waitingFor", { names: waitingFor.join(", ") })}
          </p>
        )}
      </section>

      <PoolView pool={draft.pool} />

      <div className="lobby__buttons">
        <button type="button" className="button" onClick={onLeave}>
          {t("draft.leave")}
        </button>
      </div>
    </div>
  );
}

function SeatsBar({
  info,
  mySeat,
  canHandOver,
  onHandOver,
}: {
  info: DraftInfo;
  mySeat: number;
  canHandOver: boolean;
  onHandOver: (seat: number) => void;
}) {
  const t = useT();
  return (
    <ul className="draft__seats" aria-label={t("lobby.seats")}>
      {info.seats.map((s) => (
        <li key={s.seat} className={`draft__seat ${s.picking ? "draft__seat--picking" : ""}`}>
          <span className="draft__seat-name">
            {s.name}
            {s.seat === mySeat && ` (${t("table.you")})`}
          </span>
          <span className="muted">{seatStatus(t, s)}</span>
          {canHandOver && s.kind === "human" && !s.connected && !s.auto && s.seat !== mySeat && (
            <button type="button" className="button button--small" onClick={() => onHandOver(s.seat)}>
              {t("draft.handToAi")}
            </button>
          )}
        </li>
      ))}
    </ul>
  );
}

function seatStatus(t: ReturnType<typeof useT>, s: DraftSeatState): string {
  const parts = [t("draft.picks", { n: s.picks })];
  if (s.kind === "ai") parts.push(t("lobby.ai"));
  else if (s.auto) parts.push(t("draft.autoSeat"));
  else if (!s.connected) parts.push(t("lobby.disconnected"));
  parts.push(s.picking ? t("draft.picking") : t("draft.picked"));
  return parts.join(" · ");
}

/** Your picks so far, grouped by colour for reading. */
/** title: heading instead of "Your picks (n)" (the replay shows other seats' pools too). */
export function PoolView({ pool, title }: { pool: readonly DraftCard[]; title?: string }) {
  const t = useT();
  const { sortByRating } = useDraftRatings();
  return (
    <section className="draft__pool" aria-label={t("draft.pool")}>
      <h3>{title ?? t("draft.poolCount", { n: pool.length })}</h3>
      <CardStacks pool={pool} indices={poolOrder(pool, sortByRating)} />
    </section>
  );
}
