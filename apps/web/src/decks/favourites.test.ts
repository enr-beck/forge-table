import { act, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import {
  FAVOURITES_KEY,
  favouritesFirst,
  loadFavourites,
  resetFavouritesForTests,
  toggled,
  useFavourites,
} from "./favourites.ts";

afterEach(() => {
  localStorage.clear();
  resetFavouritesForTests();
});

describe("favourite decks", () => {
  it("toggles a key on and off", () => {
    const on = toggled(new Set(), "sample:red-aggro");
    expect([...on]).toEqual(["sample:red-aggro"]);
    expect([...toggled(on, "sample:red-aggro")]).toEqual([]);
  });

  it("puts favourites first and keeps the order otherwise", () => {
    expect(favouritesFirst(["a", "b", "c", "d"], (x) => x === "c" || x === "b")).toEqual(["b", "c", "a", "d"]);
  });

  it("stores the keys, and every user of the hook sees a change", () => {
    const one = renderHook(() => useFavourites());
    const two = renderHook(() => useFavourites());
    act(() => one.result.current.toggle("saved:abc"));
    expect(two.result.current.has("saved:abc")).toBe(true);
    expect([...loadFavourites()]).toEqual(["saved:abc"]);
    act(() => two.result.current.remove("saved:abc"));
    expect(one.result.current.has("saved:abc")).toBe(false);
  });

  it("survives broken storage", () => {
    localStorage.setItem(FAVOURITES_KEY, "not json");
    expect([...loadFavourites()]).toEqual([]);
    localStorage.setItem(FAVOURITES_KEY, JSON.stringify(["saved:a", 3]));
    expect([...loadFavourites()]).toEqual(["saved:a"]);
  });
});
