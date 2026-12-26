/**
 * The mother, at home. She is always at something, never the same thing twice running, and drops it for her family:
 * to wave them off, to run into the sea to meet them, and to bring them blankets when the sea brings them back. She
 * turns the asado on its iron cross over the fire and makes salteñas in the kitchen.
 */
import { towards, wrapAngle } from './math';
import { BEACH, PLACES } from './world';

export type Chore = 'washing' | 'fishing' | 'asado' | 'chopping' | 'baking' | 'porch';
export const CHORES: readonly Chore[] = ['washing', 'fishing', 'asado', 'chopping', 'baking', 'porch'];

/** The floor of the house, above the water. */
export const HOUSE_FLOOR = 1.07;

/** Her way from the foot of the porch steps to the kitchen window: up, in at the door and along. Home's metres. */
export const KITCHEN_WAY: readonly (readonly [number, number, number])[] = [
  [PLACES.house - 0.15, BEACH, -0.1],
  [PLACES.house - 0.15, HOUSE_FLOOR, -0.7],
  [PLACES.house - 0.15, HOUSE_FLOOR, -1.7],
  [PLACES.house - 0.15, HOUSE_FLOOR, -2.25],
  [PLACES.house + 1.12, HOUSE_FLOOR, -2.25],
];
const LEGS = KITCHEN_WAY.slice(1).map((to, i) => Math.hypot(to[0] - KITCHEN_WAY[i]![0], to[1] - KITCHEN_WAY[i]![1], to[2] - KITCHEN_WAY[i]![2]));
export const KITCHEN_METRES = LEGS.reduce((sum, leg) => sum + leg, 0);

/** Where she is `metres` along the way in, and which way the way leads there (0 is towards the island). */
export function onTheWay(metres: number): { x: number; y: number; z: number; yaw: number } {
  let left = Math.max(0, Math.min(KITCHEN_METRES, metres));
  let leg = 0;
  while (leg < LEGS.length - 1 && left > LEGS[leg]!) left -= LEGS[leg++]!;
  const [from, to] = [KITCHEN_WAY[leg]!, KITCHEN_WAY[leg + 1]!];
  const part = Math.min(1, left / LEGS[leg]!);
  return { x: from[0] + (to[0] - from[0]) * part, y: from[1] + (to[1] - from[1]) * part, z: from[2] + (to[2] - from[2]) * part, yaw: wrapAngle(Math.atan2(from[2] - to[2], to[0] - from[0])) };
}

/** What calls her away from it. */
export type Errand = 'greet' | 'wave' | 'meet' | 'comfort' | null;

export const CHORE_SECONDS = { least: 6, more: 6 };
const WALK = 2.1;
const RUN = 4.4;
/** Seconds to peg up a shirt, and to chop one log. */
export const PEG_SECONDS = 2.4;
export const CHOP_SECONDS = 1.8;
export const SHIRTS = 3;
/** When each porch lamp catches, from the start of that chore. */
export const LAMP_TIMES = [1.1, 2.9, 4.7] as const;
/** A cast, then the wait, then the strike and the reeling in, counted back from the end. */
export const FISHING = { cast: 1.4, strike: 2.8, reel: 2.2 } as const;

const PORCH = { from: -8.3, to: -4.9 };

/** Where she stands for each. */
const SPOT: Record<Exclude<Chore, 'porch'>, number> = {
  washing: PLACES.line + 0.55,
  fishing: PLACES.jettyEnd - 0.35,
  asado: PLACES.fire - 0.95,
  chopping: PLACES.chopping - 0.75,
  // The foot of the steps: from there she goes in.
  baking: KITCHEN_WAY[0]![0],
};

export interface Mother {
  chore: Chore;
  /** Seconds at it, once there, and how long it lasts. */
  time: number;
  length: number;
  x: number;
  /** Which way she is turned: 1 towards the sea. */
  facing: 1 | -1;
  /** Metres gone along the way into the kitchen. */
  indoor: number;
  walking: boolean;
  /** Metres walked, for the swing of her steps. */
  stride: number;
  /** A fish on the line. */
  caught: boolean;
  shirts: number;
  /** Porch lamps alight. */
  lamps: number;
  errand: Errand;
  /** Seconds on the errand, once there. */
  errandTime: number;
}

export const newMother = (): Mother => ({ chore: 'washing', time: 0, length: 9, x: SPOT.washing, facing: -1, indoor: 0, walking: false, stride: 0, caught: false, shirts: 1, lamps: 0, errand: null, errandTime: 0 });

export function chooseChore(mother: Mother, random: () => number): Chore {
  const open = CHORES.filter((chore) => chore !== mother.chore);
  return open[Math.floor(random() * open.length)]!;
}

function spotFor(mother: Mother): number {
  if (mother.errand === 'meet') return PLACES.beach - 0.2;
  if (mother.errand === 'comfort') return -2.45;
  if (mother.errand !== null) return mother.x;
  if (mother.chore !== 'porch') return SPOT[mother.chore];
  // Along the porch, lamp by lamp.
  return PORCH.from + (PORCH.to - PORCH.from) * Math.min(1, mother.time / (LAMP_TIMES[2] + 0.5));
}

function begin(mother: Mother, chore: Chore, random: () => number): void {
  mother.chore = chore;
  mother.time = 0;
  mother.caught = false;
  mother.length = CHORE_SECONDS.least + random() * CHORE_SECONDS.more;
}

export function stepMother(mother: Mother, errand: Errand, seconds: number, random: () => number): void {
  if (errand !== mother.errand) {
    const was = mother.errand;
    mother.errand = errand;
    mother.errandTime = 0;
    if (errand === null && was !== null) begin(mother, chooseChore(mother, random), random);
  }

  const spot = spotFor(mother);
  const pace = mother.errand === 'meet' || mother.errand === 'comfort' ? RUN : WALK;
  const inside = mother.errand === null && mother.chore === 'baking';
  let walking: boolean;
  if (mother.indoor > 0 && !inside) {
    // Out of the kitchen first, the way she went in.
    const before = mother.indoor;
    mother.indoor = towards(mother.indoor, 0, pace * seconds);
    mother.stride += before - mother.indoor;
    walking = true;
  } else {
    const away = spot - mother.x;
    // The porch moves under her feet as she goes along it, so she counts as there while close.
    walking = Math.abs(away) > (mother.chore === 'porch' && mother.errand === null ? 0.6 : 0.03);
    const before = mother.x;
    mother.x = towards(mother.x, spot, pace * seconds);
    mother.stride += Math.abs(mother.x - before);
    if (Math.abs(away) > 0.03) mother.facing = away > 0 ? 1 : -1;
    if (inside && !walking && mother.indoor < KITCHEN_METRES) {
      const stood = mother.indoor;
      mother.indoor = towards(mother.indoor, KITCHEN_METRES, pace * seconds);
      mother.stride += mother.indoor - stood;
      walking = true;
    }
  }
  mother.walking = walking;

  if (mother.errand !== null) {
    // Whatever she was called for, she turns to the sea.
    if (!walking) {
      mother.errandTime += seconds;
      mother.facing = 1;
    }
    return;
  }
  if (walking) return;

  // At her spot, turned to her work.
  mother.facing = mother.chore === 'fishing' || mother.chore === 'asado' || mother.chore === 'chopping' ? 1 : -1;
  const earlier = mother.time;
  mother.time += seconds;

  if (mother.chore === 'washing') {
    const pegged = Math.floor(mother.time / PEG_SECONDS - 0.7) > Math.floor(earlier / PEG_SECONDS - 0.7);
    // A full line is dry: it comes in; otherwise another goes up.
    if (pegged) mother.shirts = mother.shirts >= SHIRTS ? 0 : mother.shirts + 1;
  }
  if (mother.chore === 'porch') {
    const lit = LAMP_TIMES.filter((at) => mother.time >= at).length;
    if (lit > mother.lamps) mother.lamps = lit;
  }
  if (mother.chore === 'fishing') {
    const strike = mother.length - FISHING.strike;
    if (earlier < strike && mother.time >= strike) mother.caught = random() < 0.7;
  }
  if (mother.time >= mother.length) begin(mother, chooseChore(mother, random), random);
}
