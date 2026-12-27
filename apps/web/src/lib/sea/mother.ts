/**
 * The mother, at home. She is always at something, never the same thing twice running, and drops it for her family:
 * to wave them off, to run into the sea to meet them, and to bring them blankets when the sea brings them back. She
 * turns the asado on its iron cross over the fire and makes salteñas in the kitchen. When weather comes she sees to the
 * house, its own way for each weather.
 */
import { towards, wrapAngle } from './math';
import type { WeatherKind } from './weather';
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

/**
 * What calls her away from it: to wave, to meet them, to eat with them by the fire, to nurse them; and for a moment, a
 * hit at sea, the lighthouse lit, a falling star, or a paper lantern to send.
 */
export type Errand = 'greet' | 'wave' | 'meet' | 'comfort' | 'feast' | 'alarm' | 'cheer' | 'point' | 'send' | null;

/** What a weather asks of her. */
export type Task = 'bringIn' | 'shelter' | 'watch' | 'mussels' | 'saveAsado' | 'indoors' | 'shovel' | 'feed' | 'brew';

/** Her round in each weather. The last task of a round goes on as long as it lasts; on the ice she goes round again. */
export const ROUTINES: Record<WeatherKind, readonly Task[]> = {
  waves: ['bringIn', 'shelter', 'watch'],
  low: ['mussels'],
  high: ['saveAsado', 'bringIn', 'indoors'],
  ice: ['shovel', 'feed', 'brew'],
  hurricane: ['bringIn', 'saveAsado', 'indoors'],
};

export const TASK_SECONDS: Record<Task, number> = { bringIn: 3, shelter: 3, watch: 6, mussels: 8, saveAsado: 2.4, indoors: 8, shovel: 5, feed: 2.6, brew: 6 };

export const CHORE_SECONDS = { least: 6, more: 6 };
const WALK = 2.1;
const RUN = 4.4;
/** Seconds to turn round before she steps off the other way, so that she is never seen walking backwards. */
const PIVOT = 0.22;
/** Seconds to peg up a shirt, and to chop one log. */
export const PEG_SECONDS = 2.4;
export const CHOP_SECONDS = 1.8;
export const SHIRTS = 3;
/** Seconds she stands at each porch lamp, and into them when it catches. */
const LAMP_EVERY = 1.6;
export const LAMP_TIMES = [0.8, 2.4, 4] as const;
/** A cast, then the wait, then the strike and the reeling in, counted back from the end. */
export const FISHING = { cast: 1.4, strike: 2.8, reel: 2.2 } as const;

/** Where she stands for each of the porch lamps: a little seaward of it, so that she faces it from there. */
const PORCH = [-7.9, -6.35, -4.1] as const;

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
  /** Seconds left turning round. */
  pivot: number;
  /** Metres walked, for the swing of her steps. */
  stride: number;
  /** A fish on the line. */
  caught: boolean;
  /** The asado is ready to be turned: she leaves what she is at for it. */
  turnDue: boolean;
  shirts: number;
  /** Porch lamps alight. */
  lamps: number;
  errand: Errand;
  /** Seconds on the errand, once there. */
  errandTime: number;
  /** The weather she is seeing to, which task of its round, and seconds at it. */
  routine: WeatherKind | null;
  step: number;
  taskTime: number;
  /** What she has done to the house: the washing and the asado taken in, the fire sheltered. */
  asadoIn: boolean;
  sheltered: boolean;
}

export const newMother = (): Mother => ({
  chore: 'washing',
  time: 0,
  length: 9,
  x: SPOT.washing,
  facing: -1,
  indoor: 0,
  walking: false,
  pivot: 0,
  stride: 0,
  caught: false,
  turnDue: false,
  shirts: 1,
  lamps: 0,
  errand: null,
  errandTime: 0,
  routine: null,
  step: 0,
  taskTime: 0,
  asadoIn: false,
  sheltered: false,
});

/** The task before her, if a weather has her busy. */
export const taskOf = (mother: Mother): Task | null => (mother.routine && mother.errand === null ? ROUTINES[mother.routine][mother.step]! : null);

/** Where she stands for each task; indoors, at the foot of the steps to go in. */
const TASK_SPOT: Record<Task, number> = {
  bringIn: PLACES.line + 0.55,
  shelter: PLACES.fire - 0.75,
  watch: -4.4,
  mussels: 0.4,
  saveAsado: PLACES.fire - 0.95,
  indoors: KITCHEN_WAY[0]![0],
  shovel: -4.2,
  feed: PLACES.fire - 0.85,
  brew: PLACES.fire + 0.75,
};

export function chooseChore(mother: Mother, random: () => number): Chore {
  const open = CHORES.filter((chore) => chore !== mother.chore);
  return open[Math.floor(random() * open.length)]!;
}

function spotFor(mother: Mother): number {
  if (mother.errand === 'meet') return PLACES.beach - 0.2;
  if (mother.errand === 'comfort') return -2.45;
  if (mother.errand === 'feast') return PLACES.fire - 0.9;
  // With a lamp, down to the water.
  if (mother.errand === 'alarm' || mother.errand === 'cheer' || mother.errand === 'point' || mother.errand === 'send') return PLACES.beach - 0.6;
  if (mother.errand !== null) return mother.x;
  const task = taskOf(mother);
  if (task) return TASK_SPOT[task];
  if (mother.chore !== 'porch') return SPOT[mother.chore];
  // Along the porch, lamp by lamp.
  return PORCH[Math.min(PORCH.length - 1, Math.floor(mother.time / LAMP_EVERY))]!;
}

function begin(mother: Mother, chore: Chore, random: () => number): void {
  mother.chore = chore;
  mother.time = 0;
  mother.caught = false;
  mother.length = CHORE_SECONDS.least + random() * CHORE_SECONDS.more;
}

/** How fast she goes about each: she runs when she is called to the water. */
const RUNS: readonly Errand[] = ['meet', 'comfort', 'alarm', 'cheer', 'point'];
const HURRIES: readonly Task[] = ['bringIn', 'saveAsado'];

/** One step of a task of a weather's round, once she is there. */
function work(mother: Mother, task: Task, seconds: number): void {
  mother.taskTime += seconds;
  const done = mother.taskTime >= TASK_SECONDS[task];
  // The washing comes in a shirt at a time.
  if (task === 'bringIn') mother.shirts = Math.min(mother.shirts, Math.max(0, SHIRTS - Math.floor((mother.taskTime / TASK_SECONDS[task]) * (SHIRTS + 1))));
  // Halfway through, it is done: the asado off the fire, the board up.
  if (mother.taskTime >= TASK_SECONDS[task] / 2) {
    if (task === 'saveAsado') mother.asadoIn = true;
    if (task === 'shelter') mother.sheltered = true;
  }
  if (!done) return;
  const round = ROUTINES[mother.routine!];
  if (mother.step < round.length - 1) mother.step += 1;
  else if (mother.routine === 'ice') mother.step = 0;
  else return;
  mother.taskTime = 0;
}

export function stepMother(mother: Mother, errand: Errand, seconds: number, random: () => number, routine: WeatherKind | null = null): void {
  if (routine !== mother.routine) {
    const was = mother.routine;
    mother.routine = routine;
    mother.step = 0;
    mother.taskTime = 0;
    if (routine === null && was !== null) {
      // The weather over, everything goes back where it was.
      Object.assign(mother, { asadoIn: false, sheltered: false });
      begin(mother, chooseChore(mother, random), random);
    }
  }
  if (errand !== mother.errand) {
    const was = mother.errand;
    mother.errand = errand;
    mother.errandTime = 0;
    if (errand === null && was !== null && !mother.routine) begin(mother, chooseChore(mother, random), random);
  }
  if (mother.turnDue && mother.chore !== 'asado' && mother.errand === null && !mother.routine) begin(mother, 'asado', random);

  const spot = spotFor(mother);
  const task = taskOf(mother);
  const pace = RUNS.includes(mother.errand) || (task && HURRIES.includes(task)) ? RUN : WALK;
  const inside = mother.errand === null && (task ? task === 'indoors' : mother.chore === 'baking');
  let walking: boolean;
  if (mother.indoor > 0 && !inside) {
    // Out of the kitchen first, the way she went in.
    const before = mother.indoor;
    mother.indoor = towards(mother.indoor, 0, pace * seconds);
    mother.stride += before - mother.indoor;
    walking = true;
  } else {
    const away = spot - mother.x;
    walking = Math.abs(away) > 0.03;
    if (walking) {
      const way = away > 0 ? 1 : -1;
      if (mother.facing !== way) Object.assign(mother, { facing: way, pivot: PIVOT });
    }
    mother.pivot = Math.max(0, mother.pivot - seconds);
    if (mother.pivot === 0) {
      const before = mother.x;
      mother.x = towards(mother.x, spot, pace * seconds);
      mother.stride += Math.abs(mother.x - before);
    }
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

  if (task) {
    // Turned to her work: the fire and the sea to her right, the line and the house to her left.
    mother.facing = task === 'bringIn' || task === 'indoors' || task === 'shovel' ? -1 : 1;
    work(mother, task, seconds);
    return;
  }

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
