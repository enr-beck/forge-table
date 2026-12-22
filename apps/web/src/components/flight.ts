/** Helpers for cards flying across the table (DrawnCards, OpponentDraws). */

/** The transform that puts `element` (at rest, origin top left) exactly over `target`. */
export function moveTo(element: Element, target: Element): string {
  const from = element.getBoundingClientRect();
  const to = target.getBoundingClientRect();
  return `translate(${to.left - from.left}px, ${to.top - from.top}px) scale(${to.width / from.width}, ${to.height / from.height})`;
}

/** Nothing moves where the browser has no Web Animations (the tests' jsdom); the callers' timers run all the same. */
export function animate(element: Element, frames: Keyframe[], options: KeyframeAnimationOptions): void {
  if ("animate" in element) element.animate(frames, options);
}

/** Setting "Animations": reduced (game/motion.ts writes the result to <html>). */
export function motionReduced(): boolean {
  return document.documentElement.dataset["motion"] === "reduced";
}
