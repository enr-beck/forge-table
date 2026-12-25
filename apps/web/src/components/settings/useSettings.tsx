import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";
import { loadAutoSettings, saveAutoSettings } from "../../game/autoSettings.ts";
import {
  loadBackgroundsSetting,
  loadBlur,
  loadBrightness,
  loadOpponentHalf,
  saveBackgroundsSetting,
  saveBlur,
  saveBrightness,
  saveOpponentHalf,
} from "../../game/backgrounds.ts";
import { loadCardBack, saveCardBack } from "../../game/cardBacks.ts";
import {
  loadCardImagesSetting,
  loadCardImageStyle,
  loadStandardArtSetting,
  saveCardImagesSetting,
  saveCardImageStyle,
  saveStandardArtSetting,
} from "../../game/cardImages.ts";
import { loadCardNameLanguage, saveCardNameLanguage } from "../../game/cardNames.ts";
import { loadDrawnPlace, saveDrawnPlace } from "../../game/drawnCards.ts";
import { loadGameLogOpen, saveGameLogOpen } from "../../game/gameLog.ts";
import { loadHandZoom, saveHandZoom } from "../../game/handZoom.ts";
import {
  loadKeywordIconLayouts,
  loadKeywordIcons,
  saveKeywordIconLayouts,
  saveKeywordIcons,
} from "../../game/keywordIcons.ts";
import { loadLiftPlayable, saveLiftPlayable } from "../../game/liftPlayable.ts";
import { loadMotion, saveMotion } from "../../game/motion.ts";
import { loadSeasonal, saveSeasonal } from "../../game/season.ts";
import { loadSoundSettings, saveSoundSettings } from "../../game/sounds.ts";
import { loadStackSide, saveStackSide } from "../../game/stackSide.ts";
import { loadTableOptions, saveTableOptions } from "../../game/tableOptions.ts";
import { loadTimings, saveTimings } from "../../game/timings.ts";
import { loadLocale, saveLocale, type Locale } from "../../i18n/index.ts";

/** One setting kept in this browser: how it is read, and how it is written after a change. */
interface Stored<T> {
  readonly load: () => T;
  readonly save: (next: T, before: T) => void;
}
const stored = <T,>(load: () => T, save: (next: T, before: T) => void): Stored<T> => ({ load, save });

/** Every setting of the player. A new one needs a line here and its control in the settings popup. */
const SETTINGS = {
  locale: stored<Locale>(() => loadLocale(navigator.languages), saveLocale),
  timings: stored(loadTimings, saveTimings),
  motion: stored(loadMotion, saveMotion),
  cardImages: stored(loadCardImagesSetting, saveCardImagesSetting),
  standardArt: stored(loadStandardArtSetting, saveStandardArtSetting),
  /** null = as the language of the texts. */
  cardNames: stored(loadCardNameLanguage, saveCardNameLanguage),
  imageStyle: stored(loadCardImageStyle, saveCardImageStyle),
  keywordIcons: stored(loadKeywordIcons, saveKeywordIcons),
  keywordIconLayouts: stored(loadKeywordIconLayouts, saveKeywordIconLayouts),
  backgrounds: stored(loadBackgroundsSetting, saveBackgroundsSetting),
  opponentHalf: stored(loadOpponentHalf, saveOpponentHalf),
  brightness: stored(loadBrightness, saveBrightness),
  blur: stored(loadBlur, saveBlur),
  auto: stored(loadAutoSettings, saveAutoSettings),
  stackSide: stored(loadStackSide, saveStackSide),
  handZoom: stored(loadHandZoom, saveHandZoom),
  liftPlayable: stored(loadLiftPlayable, saveLiftPlayable),
  seasonal: stored(loadSeasonal, saveSeasonal),
  drawnPlace: stored(loadDrawnPlace, saveDrawnPlace),
  tableOptions: stored(loadTableOptions, saveTableOptions),
  cardBack: stored(loadCardBack, saveCardBack),
  sound: stored(loadSoundSettings, saveSoundSettings),
  /** Forge's game log at the table (phase 036): open or closed. */
  logOpen: stored(loadGameLogOpen, saveGameLogOpen),
} as const;

type SettingName = keyof typeof SETTINGS;
export type Settings = { readonly [K in SettingName]: ReturnType<(typeof SETTINGS)[K]["load"]> };

interface SettingsValue {
  readonly settings: Settings;
  /** Changes one setting and writes it down in this browser. */
  readonly change: <K extends SettingName>(name: K, next: Settings[K]) => void;
  /** Reads all settings again, after an import, a reset, or changes that came with the personal code. */
  readonly reload: () => void;
}

const SettingsContext = createContext<SettingsValue | null>(null);

function loadAll(): Settings {
  return Object.fromEntries(
    Object.entries(SETTINGS).map(([name, setting]) => [name, setting.load()]),
  ) as unknown as Settings; // fromEntries does not know the type of each entry
}

/** Keeps the player's settings for everything inside it, see useSettings. */
export function SettingsProvider({ initialLocale, children }: { initialLocale: Locale; children: ReactNode }) {
  const [settings, setSettings] = useState<Settings>(() => ({ ...loadAll(), locale: initialLocale }));
  const change = useCallback(
    <K extends SettingName>(name: K, next: Settings[K]) => {
      const { save } = SETTINGS[name] as unknown as Stored<Settings[K]>; // the entry of this very name
      save(next, settings[name]);
      setSettings((all) => ({ ...all, [name]: next }));
    },
    [settings],
  );
  const reload = useCallback(() => setSettings(loadAll()), []);
  const value = useMemo(() => ({ settings, change, reload }), [settings, change, reload]);
  return <SettingsContext value={value}>{children}</SettingsContext>;
}

/** The player's settings and the way to change them. */
export function useSettings(): SettingsValue {
  const value = useContext(SettingsContext);
  if (value === null) throw new Error("useSettings outside of SettingsProvider");
  return value;
}
