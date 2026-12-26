/** Small pure helpers for the sea game. */

export const TAU = Math.PI * 2;

export const clamp = (value: number, low: number, high: number): number => Math.max(low, Math.min(high, value));

export const lerp = (from: number, to: number, part: number): number => from + (to - from) * part;

/** 0 up to `from`, 1 from `to` on, and a smooth step between. */
export function smooth(from: number, to: number, value: number): number {
  const part = clamp((value - from) / (to - from), 0, 1);
  return part * part * (3 - 2 * part);
}

/** Moves towards `to` by at most `most`. */
export const towards = (from: number, to: number, most: number): number => from + clamp(to - from, -most, most);

/** The same angle, between -π and π. */
export const wrapAngle = (angle: number): number => Math.atan2(Math.sin(angle), Math.cos(angle));

/** Smooth noise in space, from 0 to 1, the same on every visit. */
export function noise(x: number, y: number, z: number): number {
  const hash = (i: number, j: number, k: number) => {
    const v = Math.sin(i * 127.1 + j * 311.7 + k * 74.7) * 43758.5453;
    return v - Math.floor(v);
  };
  const [i, j, k] = [Math.floor(x), Math.floor(y), Math.floor(z)];
  const ease = (t: number) => t * t * (3 - 2 * t);
  const [u, v, w] = [ease(x - i), ease(y - j), ease(z - k)];
  return lerp(
    lerp(lerp(hash(i, j, k), hash(i + 1, j, k), u), lerp(hash(i, j + 1, k), hash(i + 1, j + 1, k), u), v),
    lerp(lerp(hash(i, j, k + 1), hash(i + 1, j, k + 1), u), lerp(hash(i, j + 1, k + 1), hash(i + 1, j + 1, k + 1), u), v),
    w,
  );
}

/** A value that is never set directly: it is pulled towards a target and settles. */
export interface Spring {
  x: number;
  v: number;
}

export const spring = (x = 0): Spring => ({ x, v: 0 });

/** How a spring feels: the seconds of one swing, and how much it damps (1 never overshoots). */
export interface Feel {
  stiffness: number;
  damping: number;
}

export function feel(seconds: number, ratio: number): Feel {
  const pace = TAU / seconds;
  return { stiffness: pace * pace, damping: 2 * ratio * pace };
}

/** One step, semi-implicit: stable at the game's 120 steps a second for every feel used here. */
export function pull(value: Spring, target: number, { stiffness, damping }: Feel, seconds: number): number {
  value.v += ((target - value.x) * stiffness - value.v * damping) * seconds;
  value.x += value.v * seconds;
  return value.x;
}
