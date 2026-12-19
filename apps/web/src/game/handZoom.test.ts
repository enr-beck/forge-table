import { afterEach, expect, it } from "vitest";
import { HAND_ZOOM_DEFAULT, HAND_ZOOM_KEY, loadHandZoom, saveHandZoom } from "./handZoom.ts";

afterEach(() => localStorage.clear());

it("hand zoom: default, remembered (also 0 = off), unusable values ignored", () => {
  expect(loadHandZoom()).toBe(HAND_ZOOM_DEFAULT);
  saveHandZoom(0);
  expect(loadHandZoom()).toBe(0);
  saveHandZoom(80);
  expect(loadHandZoom()).toBe(80);
  for (const bad of ["", "abc", "-10", "900"]) {
    localStorage.setItem(HAND_ZOOM_KEY, bad);
    expect(loadHandZoom()).toBe(HAND_ZOOM_DEFAULT);
  }
});
