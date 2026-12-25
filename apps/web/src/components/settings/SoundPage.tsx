import {
  SAMPLE_SOUND,
  SOUND_GROUPS,
  SOUND_VOLUME_STEP,
  type SoundKind,
  type SoundSettings,
} from "../../game/sounds.ts";
import { useT } from "../../i18n/I18nContext.tsx";
import { Slider, Switch } from "./controls.tsx";
import { useSettings } from "./useSettings.tsx";

export interface SoundPageProps {
  /** `sample` is played with the new settings, to hear the change. */
  onSound: (sound: SoundSettings, sample: SoundKind) => void;
}

/** Settings page "Sound" (phase 049; one switch per sound since phase 063). */
export function SoundPage({ onSound }: SoundPageProps) {
  const t = useT();
  const { sound } = useSettings().settings;
  return (
    <>
      <Switch
        label={t("settings.sounds")}
        hint={t("settings.soundsHint")}
        on={sound.on}
        onChange={(on) => onSound({ ...sound, on }, "yourTurn")}
      />
      <Slider
        label={t("settings.soundVolume")}
        value={sound.volume}
        text={t("settings.percent", { percent: sound.volume })}
        max={100}
        step={SOUND_VOLUME_STEP}
        disabled={!sound.on}
        onChange={(volume) => onSound({ ...sound, volume }, "yourTurn")}
      />
      {SOUND_GROUPS.map((group) => (
        <Switch
          key={group}
          label={t(`settings.sound.${group}`)}
          hint={t(`settings.sound.${group}Hint`)}
          on={!sound.muted.includes(group)}
          disabled={!sound.on}
          onChange={(on) =>
            onSound(
              { ...sound, muted: on ? sound.muted.filter((g) => g !== group) : [...sound.muted, group] },
              SAMPLE_SOUND[group],
            )
          }
        />
      ))}
    </>
  );
}
