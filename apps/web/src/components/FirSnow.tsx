import { useSeason } from "../game/season.ts";

/** Snow of a row of firs in the plain landscapes (phase 082): on their branches and on the ground they stand in. */
export function FirSnow({ ground, firs }: { ground: string; firs: string }) {
  if (useSeason() === null) return null;
  return (
    <>
      <path className="scene__snow" d={firs} />
      <path className="scene__snow scene__snow--ground" d={ground} />
    </>
  );
}
