/**
 * The solid world under the sea: one height for every place, so that each shore runs down to the sea bed and every rock
 * rests on it. Metres; `x` along the sea, `z` towards us, 0 at still water.
 */
import { lerp, noise, smooth } from './math';
import { BEACH, PLACES, ROCK } from './world';

/** The open sea bed. */
export const BED = -6.2;

/** The sea bed's low dunes. */
export const bedHeight = (x: number, z: number): number => BED + (noise(x * 0.24, z * 0.3, 1) - 0.5) * 0.9 + (noise(x * 0.9, z, 2) - 0.5) * 0.24;

/** The lie of the home shore along the sea: flat by the house, a beach, then the drop into deep water. */
function homeProfile(x: number): number {
  if (x < -14) return BEACH + smooth(14, 24, -x) * 0.9;
  if (x < -1.5) return BEACH;
  if (x < 1.5) return BEACH - 0.3 * ((x + 1.5) / 3);
  if (x < 3.2) return 0.12 - 0.75 * ((x - 1.5) / 1.7);
  return Math.max(BED, -0.63 - (x - 3.2) * 2.6);
}

/** The island's: up out of the deep to the flat rock the lighthouse stands on, and down again beyond. */
function islandProfile(x: number): number {
  const foot = PLACES.pier - 0.3;
  const top = PLACES.crank - 0.6;
  if (x < foot) return Math.max(BED, -1.6 - (foot - x) * 1.2);
  if (x < top) return lerp(-1.6, ROCK, smooth(foot, top, x));
  if (x < PLACES.lighthouse + 4.3) return ROCK;
  return Math.max(BED, ROCK - (x - PLACES.lighthouse - 4.3) * 0.42);
}

/** Towards the glass a shore eases into the water and then falls away to the bed. */
function banked(top: number, x: number, z: number): number {
  // Well above the bed and short of the drop, the bed plays no part: no need to work its dunes out.
  if (z <= 1.25 && top > BED + 1.6) return top - 0.75 * smooth(0.3, 1.4, z);
  const floor = bedHeight(x, z);
  if (top <= floor) return floor;
  const shallows = Math.min(0.75, top - floor) * smooth(0.3, 1.4, z);
  return lerp(top - shallows, floor, smooth(1.25, 2.5, z));
}

export const homeHeight = (x: number, z: number): number => banked(homeProfile(x), x, z);
export const islandHeight = (x: number, z: number): number => banked(islandProfile(x), x, z);

export interface Rock {
  x: number;
  z: number;
  radius: number;
}

/** A boulder's lowest face is at least this far below its middle, in radii. */
export const ROCK_SOLE = 0.36;

/** Where the middle of a rock lies: bedded into the lowest ground under it, so that no side of it hangs in the water. */
export function restingAt(rock: Rock, height: (x: number, z: number) => number): number {
  let lowest = height(rock.x, rock.z);
  for (let i = 0; i < 24; i += 1) {
    const angle = (i / 24) * Math.PI * 2;
    for (const reach of [0.35, 0.7]) lowest = Math.min(lowest, height(rock.x + Math.cos(angle) * rock.radius * reach, rock.z + Math.sin(angle) * rock.radius * reach));
  }
  // A little deeper still, for the hollows between the places measured.
  return lowest + rock.radius * (ROCK_SOLE - 0.06);
}

const rocks = (list: readonly (readonly [number, number, number])[], from = 0): Rock[] => list.map(([x, z, radius]) => ({ x: x + from, z, radius }));

/** The shingle of the home shore, and a few boulders in the shallows. */
export const HOME_ROCKS: Rock[] = rocks([
  [-12.4, 0.75, 0.34],
  [-8.9, 0.82, 0.38],
  [-6.8, 0.7, 0.26],
  [-5.1, 0.78, 0.25],
  [-2.6, 0.86, 0.4],
  [-0.9, 0.62, 0.22],
  [0.6, 0.75, 0.34],
  [1.9, 0.45, 0.55],
  [3.6, 0.1, 0.85],
  [-7.6, 1.12, 0.46],
  [-1.4, 1.16, 0.5],
  [2.8, 0.95, 0.6],
  [5.2, -1.2, 1.1],
  [6.4, 0.4, 0.8],
]);

/** The island's broken shore, measured from the foot of the lighthouse. */
export const ISLAND_ROCKS: Rock[] = rocks(
  [
    [-3.6, -1.2, 1.1],
    [-2.0, 0.75, 0.48],
    [-0.5, 0.82, 0.62],
    [1.1, 0.72, 0.42],
    [2.4, 0.86, 0.55],
    [4.1, 0.72, 0.72],
    [5.7, 0.8, 0.5],
    [6.9, -0.5, 1.2],
    [8.4, 0.4, 0.95],
    [9.9, -1.8, 1.4],
    [11.6, 0.1, 1.1],
    [13.2, -1.2, 1.5],
    [4.2, -3.4, 1.2],
    [8.3, -4.2, 1.6],
    [-2.8, -3.6, 1.1],
    [0.3, 1.1, 0.7],
    [6.2, 1.14, 0.8],
    [3.7, -2.6, 0.55],
    [-8, -1.5, 1.6],
  ],
  PLACES.lighthouse,
);

/** Loose boulders on the open sea bed. */
export const BED_ROCKS: Rock[] = rocks(
  Array.from({ length: 34 }, (_, i) => {
    const a = noise(i * 7.3, 0.5, 3);
    const b = noise(0.5, i * 3.1, 9);
    return [14 + i * 2.6 + (a - 0.5) * 2, -7 + b * 7.6, 0.35 + noise(i * 1.7, 2.5, 5) * 0.9] as const;
  }),
);
