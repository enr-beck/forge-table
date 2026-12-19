import type { DraftInfo } from "../../game/reducer.ts";
import { useT } from "../../i18n/I18nContext.tsx";

/**
 * Standings of a draft or sealed pod (phase 012): matches and games won and lost, in the gateway's order
 * (best first), and the finished matches. Only shows what the gateway counted.
 */
export function Standings({ info, you }: { info: DraftInfo; you: number }) {
  const t = useT();
  const name = (seat: number) => info.seats.find((s) => s.seat === seat)?.name ?? t("draft.freeSeat");
  return (
    <section aria-label={t("standings.heading")} className="standings">
      <h3>{t("standings.heading")}</h3>
      {info.results.length === 0 ? (
        <p className="muted">{t("standings.none")}</p>
      ) : (
        <>
          <table className="standings__table">
            <thead>
              <tr>
                <th scope="col">#</th>
                <th scope="col">{t("standings.player")}</th>
                <th scope="col">{t("standings.matches")}</th>
                <th scope="col">{t("standings.games")}</th>
              </tr>
            </thead>
            <tbody>
              {info.standings.map((row, i) => (
                <tr key={row.seat} className={row.seat === you ? "standings__row--you" : undefined}>
                  <td>{i + 1}</td>
                  <td>{name(row.seat)}</td>
                  <td>{`${row.matchWins}–${row.matchLosses}`}</td>
                  <td>{`${row.gameWins}–${row.gameLosses}`}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <ul className="standings__results" aria-label={t("standings.results")}>
            {info.results.map((r, i) => (
              <li key={i}>
                {t("standings.result", {
                  a: name(r.seatA),
                  b: name(r.seatB),
                  score: `${r.winsA}–${r.winsB}`,
                })}
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
