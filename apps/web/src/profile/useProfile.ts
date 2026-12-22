import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { storedPlayerName } from "../game/startChoices.ts";
import type { ProfileApi } from "./api.ts";
import { ProfileSync, type ProfileState } from "./profileSync.ts";

export interface Profile extends ProfileState {
  readonly create: () => Promise<void>;
  readonly connect: (code: string) => Promise<void>;
  readonly disconnect: () => void;
}

/**
 * The player's profile on the gateway (phase 065), synced on every (re)connect and after changes.
 * onApplied: entries of the browser's storage were replaced and have to be read again.
 */
export function useProfile(
  api: ProfileApi,
  connected: boolean,
  onApplied: (keys: ReadonlySet<string>) => void,
): Profile {
  const [sync] = useState(() => new ProfileSync(api));
  useEffect(() => sync.whenApplied(onApplied));
  const state = useSyncExternalStore(sync.subscribe, sync.snapshot);
  useEffect(() => sync.start(), [sync]);
  useEffect(() => {
    if (connected) void sync.sync();
  }, [sync, connected]);
  return useMemo(
    () => ({
      ...state,
      create: () => sync.create(storedPlayerName()),
      connect: (code) => sync.connect(code),
      disconnect: () => sync.disconnect(),
    }),
    [state, sync],
  );
}
