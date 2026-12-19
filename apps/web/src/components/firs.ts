/** A fir tree: x = middle, y = foot, h = height. */
export function fir(x: number, y: number, h: number): string {
  const w = h * 0.2;
  return (
    `M${x} ${y - h}l${w * 0.6} ${h * 0.36}h${-w * 0.25}l${w * 0.45} ${h * 0.3}h${-w * 0.25}l${w * 0.5} ${h * 0.34}` +
    `h${-w * 2.1}l${w * 0.5} ${-h * 0.34}h${-w * 0.25}l${w * 0.45} ${-h * 0.3}h${-w * 0.25}z`
  );
}

/** A row of firs over the whole width. */
export function firs(y: number, h: number, step: number): string {
  let path = "";
  for (let i = 0, x = -5; x < 610; i++, x += step) {
    path += fir(x + ((i * 37) % 11) - 5, y + ((i * 53) % 9), h * (0.75 + ((i * 29) % 10) / 20));
  }
  return path;
}
