import { createContext, use } from "react";
import { readStored, writeStored } from "../net/storage.ts";

/**
 * Seasonal look (phase 082), by the date of the player's computer: snow from December to February, over Christmas a
 * fir garland as well, at the turn of the year fireworks. Decoration only.
 */
export const SEASONS = ["winter", "christmas", "newyear"] as const;
export type Season = (typeof SEASONS)[number];

export function seasonOf(date: Date): Season | null {
  const month = date.getMonth() + 1;
  const day = date.getDate();
  if ((month === 12 && day === 31) || (month === 1 && day === 1)) return "newyear";
  if (month === 12 && day <= 26) return "christmas";
  return month === 12 || month <= 2 ? "winter" : null;
}

/** The season to show: by date, or another one with ?season=winter (christmas, newyear) in the address, to try it. */
export function currentSeason(date = new Date(), search = window.location.search): Season | null {
  const asked = new URLSearchParams(search).get("season");
  return SEASONS.find((s) => s === asked) ?? seasonOf(date);
}

/** localStorage key of the setting "Seasonal look" ("on" / "off"; missing = on). */
export const SEASON_KEY = "forge-table.season";

export const loadSeasonal = (): boolean => readStored("local", SEASON_KEY) !== "off";

export function saveSeasonal(on: boolean): void {
  writeStored("local", SEASON_KEY, on ? "on" : "off");
}

/** What the start page and the table show; null = nothing seasonal. */
export const SeasonContext = createContext<Season | null>(null);
export const useSeason = (): Season | null => use(SeasonContext);
