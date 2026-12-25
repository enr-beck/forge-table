/** Where each spark starts and how long it takes to rise: fixed, so the picture is the same on every visit. */
const EMBERS = Array.from({ length: 24 }, (_, i) => ({
  left: `${(i * 37) % 100}%`,
  delay: `${(-((i * 0.73) % 6)).toFixed(2)}s`,
  duration: `${5 + ((i * 7) % 4)}s`,
  size: i % 5 === 0 ? "large" : i % 3 === 0 ? "small" : "",
}));

/** Sparks rising from the bottom of the start page's landscape (phase 055); decoration, hidden with reduced motion. */
export function Embers() {
  return (
    <div className="embers">
      {EMBERS.map((e, i) => (
        <span
          key={i}
          className={e.size === "" ? "embers__spark" : `embers__spark embers__spark--${e.size}`}
          style={{ left: e.left, animationDelay: e.delay, animationDuration: e.duration }}
        />
      ))}
    </div>
  );
}
