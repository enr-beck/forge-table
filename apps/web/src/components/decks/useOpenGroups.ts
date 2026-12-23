import { useState } from "react";

/**
 * Which groups of a deck list are open (phase 084). Browsing starts with all of them closed, searching with all of
 * them open (`searching`, also for a list with a single group); a click changes one group, and only for the state it was made in.
 */
export function useOpenGroups(searching: boolean) {
  const [toggled, setToggled] = useState<ReadonlySet<string>>(new Set());
  const id = (key: string) => `${searching ? "search" : "browse"}/${key}`;
  return {
    isOpen: (key: string) => toggled.has(id(key)) !== searching,
    toggle: (key: string) =>
      setToggled((before) => {
        const after = new Set(before);
        if (!after.delete(id(key))) after.add(id(key));
        return after;
      }),
  };
}
