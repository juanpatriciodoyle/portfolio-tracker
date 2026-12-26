/**
 * The surface of the sea. The boat floats on these numbers and the water's shader is built from the same ones, so what
 * is seen is what is ridden. Heights are metres above still water; `x` runs from the shore at home towards the island.
 */
import { TAU } from './math';

/** Three swells rolling towards home: height (m), length (m), speed (m/s) and where each starts. */
export const WAVES = [
  { height: 0.13, length: 11, speed: 1.7, start: 0 },
  { height: 0.075, length: 5.2, speed: 1.35, start: 1.9 },
  { height: 0.032, length: 2.3, speed: 0.95, start: 4.1 },
] as const;

/** How much the swells lean with distance from the glass, so the surface behind does not read as stripes. */
export const LEAN = 0.35;
/** How much sharper the crests are than the troughs. */
export const CREST = 0.2;

/** A single hump that travels: the wave that carries a lost trip home. */
export interface Bore {
  x: number;
  height: number;
}

export const BORE_WIDTH = 2.6;

/** Ridges that can roll at once, in big waves. */
export const RIDGES = 4;
/** How far a ridge reaches ahead of its crest, where it is steep, and behind it, where it is not. */
export const RIDGE = { front: 0.75, back: 1.7 } as const;

/** A wall of water rolling `face` (1 towards the island, -1 towards home), steeper on that side. */
export interface Ridge {
  x: number;
  height: number;
  face: number;
}

/** What the weather has done to the water. */
export interface Sea {
  /** How far the whole surface stands above or below still water. */
  tide: number;
  /** How much of the usual swell there is: none under ice, more in a storm. */
  swell: number;
  ridges: readonly Ridge[];
  bore: Bore;
}

export const stillSea = (): Sea => ({ tide: 0, swell: 1, ridges: Array.from({ length: RIDGES }, () => ({ x: 0, height: 0, face: -1 as const })), bore: { x: 0, height: 0 } });

const STILL: Sea = stillSea();

export const waveNumber = (length: number): number => TAU / length;

export function ridgeHeight(ridge: Ridge, x: number): number {
  if (ridge.height <= 0) return 0;
  const ahead = (x - ridge.x) * ridge.face;
  return ridge.height * Math.exp(-((ahead / (ahead > 0 ? RIDGE.front : RIDGE.back)) ** 2));
}

export function waveHeight(x: number, z: number, time: number, sea: Sea = STILL): number {
  let height = 0;
  for (const wave of WAVES) {
    const k = waveNumber(wave.length);
    const phase = k * (x + LEAN * z + wave.speed * time) + wave.start;
    height += wave.height * (Math.sin(phase) - CREST * Math.cos(2 * phase));
  }
  height *= sea.swell;
  for (const ridge of sea.ridges) height += ridgeHeight(ridge, x);
  const { bore } = sea;
  if (bore.height > 0) height += bore.height * Math.exp(-(((x - bore.x) / BORE_WIDTH) ** 2));
  return height + sea.tide;
}

/** Metres of rise per metre to the right. */
export const waveSlope = (x: number, time: number, sea?: Sea): number => (waveHeight(x + 0.4, 0, time, sea) - waveHeight(x - 0.4, 0, time, sea)) / 0.8;
