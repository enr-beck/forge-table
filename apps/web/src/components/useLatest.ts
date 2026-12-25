import { useEffect, useRef, type RefObject } from "react";

/**
 * A ref that always holds the newest `value`. For functions from the caller, which may be new on every render: an
 * effect that calls one through the ref does not run again for it (and does not ask the gateway again).
 */
export function useLatest<T>(value: T): RefObject<T> {
  const latest = useRef(value);
  useEffect(() => {
    latest.current = value;
  }, [value]);
  return latest;
}
