import { readStored, writeStored } from "../net/storage.ts";

/** What the client clicks for you; changed in the settings popup, remembered by the browser. */
export interface AutoSettings {
  /** Pay mana with Forge's Auto button (useAutoPay). */
  readonly autoPay: boolean;
  /** Pass when something is on the stack and you cannot respond (useAutoPass). */
  readonly autoPass: boolean;
  /** End your main phase when nothing is left to play (useAutoPass). */
  readonly autoEndMain: boolean;
  /** Ask for the order of your abilities that trigger at the same time; off = Forge's order (useAutoOrder). */
  readonly orderTriggers: boolean;
}

export const AUTO_DEFAULTS: AutoSettings = { autoPay: true, autoPass: true, autoEndMain: true, orderTriggers: true };

/** localStorage keys ("on" / "off"; missing = default). */
export const AUTO_KEYS: Readonly<Record<keyof AutoSettings, string>> = {
  autoPay: "forge-table.autoPay",
  autoPass: "forge-table.autoPass",
  autoEndMain: "forge-table.autoEndMain",
  orderTriggers: "forge-table.orderTriggers",
};

function load(name: keyof AutoSettings): boolean {
  const stored = readStored("local", AUTO_KEYS[name]);
  return stored === null ? AUTO_DEFAULTS[name] : stored === "on";
}

export function loadAutoSettings(): AutoSettings {
  return {
    autoPay: load("autoPay"),
    autoPass: load("autoPass"),
    autoEndMain: load("autoEndMain"),
    orderTriggers: load("orderTriggers"),
  };
}

export function saveAutoSetting(name: keyof AutoSettings, on: boolean): void {
  writeStored("local", AUTO_KEYS[name], on ? "on" : "off");
}
