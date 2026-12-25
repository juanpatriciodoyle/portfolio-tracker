/**
 * Width of a bar as a percentage of the largest bar beside it. Pure drawing arithmetic: the
 * amounts themselves come from the API.
 */
export function barWidthPercent(value: number, largest: number): number {
  if (!(largest > 0) || !(value > 0)) return 0;
  return Math.min(100, (value / largest) * 100);
}

const clampPercent = (percent: number): number => (percent > 0 ? Math.min(100, percent) : 0);

/**
 * A bar fill that is always as wide as its track, slid left until only `percent` of it shows. The track clips it, so the
 * fill moves on the compositor instead of resizing (a width change lays the page out again on every frame).
 */
export function barSlide(percent: number): string {
  return `translateX(${clampPercent(percent) - 100}%)`;
}

/** The same bar as a fraction of its track, for fills that already grow from the left with `scaleX`. */
export function barScale(percent: number): string {
  return `scaleX(${clampPercent(percent) / 100})`;
}
