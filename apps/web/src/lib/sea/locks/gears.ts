/**
 * The second lock: gears on pegs between the wheel the twins crank and the clock that turns the lamp. Each peg takes one
 * of three sizes and only one meshes with the gear before it: too small leaves a gap, too big jams. What meshes turns at
 * once, up to the first peg that does not, and with all of them meshed the clock runs and the way opens.
 */
import { clamp } from '../math';
import type { Turn } from './lock';

/** Metres on the panel: the pitch radius of each size, small to large, those of the two wheels that stay, and a tooth. */
export const GEAR = { radius: [0.055, 0.095, 0.135], drive: 0.1, clock: 0.11, tooth: 0.012 } as const;
export const PEGS = 5;

/**
 * Where a train is laid, in metres from the panel's middle: the drive's x, how far up, down or right a wheel may stand,
 * how far right the clock must come, how steeply a link may lean (radians), the least air between wheels that do not mesh,
 * and how often one choice of sizes is tried before another is made.
 */
const TRAIN = { drive: -0.37, reach: 0.35, clock: 0.18, lean: 1.45, air: 0.01, tries: 200 } as const;
/** The sizes a train is made of: all three in every one, and never so many large that it could not fit. */
const MIXES = [
  [0, 0, 1, 1, 2],
  [0, 0, 1, 2, 2],
  [0, 1, 1, 2, 2],
  [0, 1, 1, 1, 2],
] as const;
/** At least this many pegs start with a wrong size. */
const WRONG = 3;

export interface Spot {
  x: number;
  y: number;
}

export interface Gears {
  kind: 'gears';
  drive: Spot;
  pegs: Spot[];
  clock: Spot;
  /** The size that meshes on each peg, and the one on it now: 0 small, 1 middle, 2 large. */
  fits: number[];
  size: number[];
}

const apart = (a: Spot, b: Spot): number => Math.hypot(a.x - b.x, a.y - b.y);

/** Wheels of these radii laid from the drive, each touching the one before: null if they leave the panel or brush another. */
function lay(radii: readonly number[], random: () => number): Spot[] | null {
  const spots: Spot[] = [{ x: TRAIN.drive, y: (random() * 2 - 1) * TRAIN.reach }];
  for (let i = 1; i < radii.length; i += 1) {
    const from = spots[i - 1]!;
    const link = radii[i - 1]! + radii[i]!;
    const lean = (random() * 2 - 1) * TRAIN.lean;
    const at = { x: from.x + link * Math.cos(lean), y: from.y + link * Math.sin(lean) };
    const clear = (other: Spot, j: number) => apart(at, other) > radii[j]! + radii[i]! + 2 * GEAR.tooth + TRAIN.air;
    if (at.x > TRAIN.reach || Math.abs(at.y) > TRAIN.reach || !spots.slice(0, -1).every(clear)) return null;
    spots.push(at);
  }
  return spots.at(-1)!.x < TRAIN.clock ? null : spots;
}

/** A size for every peg, at random but with enough of them wrong. */
function scrambled(fits: readonly number[], random: () => number): number[] {
  for (;;) {
    const size = fits.map(() => Math.floor(random() * GEAR.radius.length));
    if (size.filter((each, peg) => each !== fits[peg]).length >= WRONG) return size;
  }
}

export function newGears(random: () => number): Gears {
  for (;;) {
    const fits: number[] = [...MIXES[Math.floor(random() * MIXES.length)]!];
    for (let i = fits.length - 1; i > 0; i -= 1) {
      const j = Math.floor(random() * (i + 1));
      [fits[i], fits[j]] = [fits[j]!, fits[i]!];
    }
    const radii = [GEAR.drive, ...fits.map((size) => GEAR.radius[size]!), GEAR.clock];
    for (let tried = 0; tried < TRAIN.tries; tried += 1) {
      const spots = lay(radii, random);
      if (spots) return { kind: 'gears', drive: spots[0]!, pegs: spots.slice(1, -1), clock: spots.at(-1)!, fits, size: scrambled(fits, random) };
    }
  }
}

export const gearsPieces = (lock: Gears): number => lock.pegs.length;

/** How many gears turn: those before the first that does not mesh. */
function turning(lock: Gears): number {
  const first = lock.size.findIndex((size, peg) => size !== lock.fits[peg]);
  return first < 0 ? lock.size.length : first;
}

/** A click, or one turn of the glimmer: the next size up or down, round from the largest to the smallest. */
export function gearsTurn(lock: Gears, { piece, way }: Turn): boolean {
  lock.size[piece] = (lock.size[piece]! + way + GEAR.radius.length) % GEAR.radius.length;
  return true;
}

/** Left and right choose a peg; up and down put a larger or a smaller gear on it, and stop at the largest and the smallest. */
export function gearsPress(lock: Gears, chosen: number, across: -1 | 0 | 1, up: -1 | 0 | 1): { chosen: number; turned: boolean } {
  const next = (chosen + across + lock.pegs.length) % lock.pegs.length;
  const size = clamp(lock.size[next]! + up, 0, GEAR.radius.length - 1);
  const turned = size !== lock.size[next];
  lock.size[next] = size;
  return { chosen: next, turned };
}

export const gearsOpen = (lock: Gears): boolean => turning(lock) === lock.pegs.length;

/** The first peg that does not mesh, and the one turn that puts the right gear on it. */
export function gearsNext(lock: Gears): Turn | null {
  const piece = turning(lock);
  if (piece === lock.pegs.length) return null;
  return { piece, way: (lock.size[piece]! + 1) % GEAR.radius.length === lock.fits[piece] ? 1 : -1 };
}

/** How near it is to opening: what turns, which is what he can see. */
export const gearsScore = (lock: Gears): number => turning(lock);

export const gearsSetting = (lock: Gears, piece: number): number => lock.size[piece]!;

export const gearsWorking = (lock: Gears, piece: number): number => (piece < turning(lock) ? 1 : 0);

/** How many pegs, then where the drive, the clock and each peg stand. */
export const gearsLayout = (lock: Gears): number[] => [lock.pegs.length, ...[lock.drive, lock.clock, ...lock.pegs].flatMap(({ x, y }) => [x, y])];

/** The train as the drawing reads it back from its layout, with the radius that meshes on each peg. */
export function readGears(layout: readonly number[]): { drive: Spot; clock: Spot; pegs: Spot[]; fit: number[] } {
  const spot = (at: number): Spot => ({ x: layout[at]!, y: layout[at + 1]! });
  const [drive, clock] = [spot(1), spot(3)];
  const pegs = Array.from({ length: Math.round(layout[0]!) }, (_, peg) => spot(5 + 2 * peg));
  let before: number = GEAR.drive;
  const fit = pegs.map((at, peg) => (before = apart(at, pegs[peg - 1] ?? drive) - before));
  return { drive, clock, pegs, fit };
}

export const gearsFocus = (lock: Gears, chosen: number): Spot => ({ ...lock.pegs[clamp(chosen, 0, lock.pegs.length - 1)]! });

/** The least reach of a click round a peg, so that the small gears are not fiddly. */
const REACH = 0.08;

/** The peg whose gear is under a point of the panel, the nearest middle winning where they crowd. */
export function gearAt(lock: Gears, x: number, y: number): number | null {
  let found: number | null = null;
  let near = Number.POSITIVE_INFINITY;
  lock.pegs.forEach((at, peg) => {
    const away = apart(at, { x, y });
    if (away < near && away < Math.max(REACH, GEAR.radius[lock.size[peg]!]! + GEAR.tooth)) [found, near] = [peg, away];
  });
  return found;
}
