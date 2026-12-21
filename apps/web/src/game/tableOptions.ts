import { readStored, writeStored } from "../net/storage.ts";

/** Display settings of the table added in phase 047; changed in the settings popup, remembered by the browser. */
export interface TableOptions {
  /** Game log: newest entry at the top (on) or at the bottom (off). */
  readonly logNewestFirst: boolean;
  /** Your zones: graveyard before the library (on, the default since phase 047) or library first (off). */
  readonly graveyardFirst: boolean;
  /** Draft and sealed (phase 058): Forge's pick score as a badge on pack and pool cards. Off by default, so numbers don't steer a draft among friends. */
  readonly showRatings: boolean;
  /** Draft and sealed: pack and pool sorted by Forge's pick score (on) or by colour (off); the switch shows only while ratings are shown. */
  readonly sortByRating: boolean;
}

export const TABLE_OPTION_DEFAULTS: TableOptions = {
  logNewestFirst: true,
  graveyardFirst: true,
  showRatings: false,
  sortByRating: false,
};

/** localStorage keys ("on" / "off"; missing = default). */
export const TABLE_OPTION_KEYS: Readonly<Record<keyof TableOptions, string>> = {
  logNewestFirst: "forge-table.logNewestFirst",
  graveyardFirst: "forge-table.graveyardFirst",
  showRatings: "forge-table.showRatings",
  sortByRating: "forge-table.sortByRating",
};

function load(name: keyof TableOptions): boolean {
  const stored = readStored("local", TABLE_OPTION_KEYS[name]);
  return stored === null ? TABLE_OPTION_DEFAULTS[name] : stored === "on";
}

export function loadTableOptions(): TableOptions {
  return {
    logNewestFirst: load("logNewestFirst"),
    graveyardFirst: load("graveyardFirst"),
    showRatings: load("showRatings"),
    sortByRating: load("sortByRating"),
  };
}

export function saveTableOption(name: keyof TableOptions, on: boolean): void {
  writeStored("local", TABLE_OPTION_KEYS[name], on ? "on" : "off");
}
