/**
 * The mother, at home. She is always at something, never the same thing twice running, and drops it for her family:
 * to wave them off, to run into the sea to meet them, and to bring them blankets when the sea brings them back. She
 * turns the asado on its iron cross over the fire and makes salteñas in the kitchen. When weather comes she sees to the
 * house, its own way for each weather.
 */
import { CLAY_OVEN } from './gifts';
import { towards, wrapAngle } from './math';
import type { WeatherKind } from './weather';
import { BEACH, PLACES } from './world';
import { ASHORE } from './rescue';

/** What she may turn to, and what follows chopping: the pieces gathered, then carried off and put in to burn. */
export type Chore = 'washing' | 'fishing' | 'asado' | 'chopping' | 'baking' | 'porch' | 'gather' | 'stoke';
export const CHORES: readonly Chore[] = ['washing', 'fishing', 'asado', 'chopping', 'baking', 'porch'];
/** The chores of one load of wood: none is dropped for the asado's turn. */
const WOOD: readonly Chore[] = ['chopping', 'gather', 'stoke'];
/** Seconds to gather the pieces, and to put them in. */
export const GATHER_SECONDS = 1.4;
export const STOKE_SECONDS = 1.8;
/** How long she goes on chopping while she waits to be told it is enough. */
const UNTIL_TOLD = 30;
/** Where she stands at the clay oven, beside its mouth, and how far in from the line she walks. */
export const AT_OVEN = { x: CLAY_OVEN.x + 0.85, z: -0.45 } as const;

/** Where each sits by the fire to eat, after the dance. */
export const DINNER = { father: PLACES.fire + 1.05, twinA: PLACES.fire - 1.7, twinB: PLACES.fire + 1.8, mother: PLACES.fire - 0.9 } as const;
/** Who she takes a salteña to, in this order, where she stands for it, behind them, and which way she turns. */
export const SERVING = [
  { who: 'twinA', x: DINNER.twinA + 0.5, facing: -1 },
  { who: 'father', x: DINNER.father - 0.5, facing: 1 },
  { who: 'twinB', x: DINNER.twinB - 0.4, facing: 1 },
] as const;
/** Seconds to feed the turtle, to fold the salteñas, to hand one over, and at the meal before she gets up again. */
export const FEED_SECONDS = 2.6;
export const FOLD_SECONDS = 5;
export const HAND_SECONDS = 0.9;
export const DINE_SECONDS = 9;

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
export type Errand = 'greet' | 'wave' | 'meet' | 'comfort' | 'feast' | 'alarm' | 'cheer' | 'point' | 'send'
  // After the dance, in this order: the asado back out, the turtle fed, the salteñas made and served, the feast, and then
  // the washing a flood or a storm made her take in.
  | 'asado' | 'turtle' | 'saltenas' | 'serve' | 'hang' | null;

/** What a weather asks of her, and putting back what she took in against one. */
export type Task = 'bringIn' | 'shelter' | 'watch' | 'mussels' | 'saveAsado' | 'indoors' | 'shovel' | 'feed' | 'brew' | 'setOut' | 'hang';
/** A weather she is seeing to, or the putting back after one. */
export type Round = WeatherKind | 'after';

/** Her round in each. The last task of a round goes on as long as it lasts; on the ice she goes round again. */
export const ROUTINES: Record<Round, readonly Task[]> = {
  waves: ['bringIn', 'shelter', 'watch'],
  low: ['mussels'],
  high: ['saveAsado', 'bringIn', 'indoors'],
  ice: ['shovel', 'feed', 'brew'],
  hurricane: ['bringIn', 'saveAsado', 'indoors'],
  after: ['setOut', 'hang'],
};

export const TASK_SECONDS: Record<Task, number> = { bringIn: 3, shelter: 3, watch: 6, mussels: 8, saveAsado: 2.4, indoors: 8, shovel: 5, feed: 2.6, brew: 6, setOut: 1.8, hang: 3 };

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
  chopping: PLACES.chopping + 0.75,
  gather: PLACES.chopping + 0.75,
  // To the asado's fire until the clay oven is won.
  stoke: PLACES.fire - 0.95,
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
  /** The round she is on, which task of it, and seconds at it. */
  routine: Round | null;
  step: number;
  taskTime: number;
  /** What she has done to the house: the washing and the asado taken in, the fire sheltered. */
  asadoIn: boolean;
  sheltered: boolean;
  /** Wood is chopped that has not yet been put in to burn. */
  chopped: boolean;
  /** The clay oven is there to take it. */
  oven: boolean;
  /** After the dance: the turtle fed, the salteñas made, how many have been handed one, and the meal eaten. */
  fed: boolean;
  baked: boolean;
  served: number;
  dined: boolean;
  /** A flood or a storm made her take the washing in, and it has not gone back out. */
  washingIn: boolean;
  /** The turtle has reached the water's edge. */
  turtleBeached: boolean;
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
  chopped: false,
  oven: false,
  fed: false,
  baked: false,
  served: 0,
  dined: false,
  washingIn: false,
  turtleBeached: false,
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
  setOut: PLACES.fire - 0.95,
  hang: PLACES.line + 0.55,
};

/** What she sees to once the dancing is done, with the turtle come home with them or not. */
export function afterDance(mother: Mother, turtle: boolean): Errand {
  if (mother.asadoIn || (mother.errand === 'asado' && mother.errandTime < TASK_SECONDS.setOut)) return 'asado';
  if (turtle && !mother.fed) return 'turtle';
  if (!mother.baked) return 'saltenas';
  if (mother.served < SERVING.length) return 'serve';
  return mother.dined && mother.washingIn ? 'hang' : 'feast';
}

export function chooseChore(mother: Mother, random: () => number): Chore {
  // Wood left lying is seen to first; nothing that was taken in is worked at until it is back out.
  if (mother.chopped) return mother.chore === 'gather' ? 'stoke' : 'gather';
  const open = CHORES.filter((chore) => chore !== mother.chore && !(mother.asadoIn && (chore === 'asado' || chore === 'washing')));
  return open[Math.floor(random() * open.length)]!;
}

function spotFor(mother: Mother): number {
  if (mother.errand === 'meet') return PLACES.beach - 0.2;
  if (mother.errand === 'comfort') return -2.45;
  if (mother.errand === 'feast') return DINNER.mother;
  if (mother.errand === 'asado') return TASK_SPOT.setOut;
  if (mother.errand === 'turtle') return ASHORE.feeder;
  if (mother.errand === 'saltenas') return KITCHEN_WAY[0]![0];
  if (mother.errand === 'serve') return SERVING[Math.min(SERVING.length - 1, mother.served)]!.x;
  if (mother.errand === 'hang') return TASK_SPOT.hang;
  // With a lamp, down to the water.
  if (mother.errand === 'alarm' || mother.errand === 'cheer' || mother.errand === 'point' || mother.errand === 'send') return PLACES.beach - 0.6;
  if (mother.errand !== null) return mother.x;
  const task = taskOf(mother);
  if (task) return TASK_SPOT[task];
  if (mother.chore === 'stoke' && mother.oven) return AT_OVEN.x;
  if (mother.chore !== 'porch') return SPOT[mother.chore];
  // Along the porch, lamp by lamp.
  return PORCH[Math.min(PORCH.length - 1, Math.floor(mother.time / LAMP_EVERY))]!;
}

function begin(mother: Mother, chore: Chore, random: () => number): void {
  mother.chore = chore;
  mother.time = 0;
  mother.caught = false;
  mother.length = chore === 'gather' ? GATHER_SECONDS : chore === 'stoke' ? STOKE_SECONDS : CHORE_SECONDS.least + random() * CHORE_SECONDS.more;
}

/** Sends her to the block, to chop until she is told it is enough. With the wood already in hand, she goes on with it. */
export function toBlock(mother: Mother): void {
  if (!WOOD.includes(mother.chore)) Object.assign(mother, { chore: 'chopping', time: 0, caught: false });
  if (mother.chore === 'chopping') mother.length = Math.max(mother.length, UNTIL_TOLD);
}

/** One more log, and she gathers what she has cut. */
export function enoughWood(mother: Mother): void {
  if (mother.chore === 'chopping') mother.length = Math.min(mother.length, mother.time + CHOP_SECONDS);
}

/** How fast she goes about each: she runs when she is called to the water. */
const RUNS: readonly Errand[] = ['meet', 'comfort', 'alarm', 'cheer', 'point', 'send'];
const HURRIES: readonly Task[] = ['bringIn', 'saveAsado', 'setOut', 'hang'];

/** The washing goes back up a shirt at a time, over the seconds it takes to hang. */
const hung = (mother: Mother, seconds: number): number => Math.max(mother.shirts, Math.min(SHIRTS, Math.floor((seconds / TASK_SECONDS.hang) * (SHIRTS + 1))));

/** One step of an errand after the dance, once she is there. */
function seeTo(mother: Mother): void {
  const { errand, errandTime: at } = mother;
  if (errand === 'asado' && at >= TASK_SECONDS.setOut / 2) mother.asadoIn = false;
  if (errand === 'turtle' && at >= FEED_SECONDS) mother.fed = true;
  if (errand === 'saltenas' && at >= FOLD_SECONDS) mother.baked = true;
  if (errand === 'serve' && at >= HAND_SECONDS && mother.served < SERVING.length) Object.assign(mother, { served: mother.served + 1, errandTime: 0 });
  if (errand === 'feast' && mother.served === SERVING.length && at >= DINE_SECONDS) mother.dined = true;
  if (errand === 'hang') {
    mother.shirts = hung(mother, at);
    if (at >= TASK_SECONDS.hang) mother.washingIn = false;
  }
}

/** One step of a task of a weather's round, once she is there. */
function work(mother: Mother, task: Task, seconds: number): void {
  mother.taskTime += seconds;
  const done = mother.taskTime >= TASK_SECONDS[task];
  // The washing comes in a shirt at a time.
  if (task === 'bringIn') mother.shirts = Math.min(mother.shirts, Math.max(0, SHIRTS - Math.floor((mother.taskTime / TASK_SECONDS[task]) * (SHIRTS + 1))));
  // The washing goes back up the same way.
  if (task === 'hang') mother.shirts = hung(mother, mother.taskTime);
  // Halfway through, it is done: the asado off the fire or back on it, the board up.
  if (mother.taskTime >= TASK_SECONDS[task] / 2) {
    if (task === 'setOut') mother.asadoIn = false;
    if (task === 'saveAsado') mother.asadoIn = true;
    if (task === 'shelter') mother.sheltered = true;
    // Only what a flood or a storm drove in is owed back after the meal.
    if (task === 'bringIn' && (mother.routine === 'high' || mother.routine === 'hurricane')) mother.washingIn = true;
  }
  if (task === 'hang' && done) mother.washingIn = false;
  if (!done) return;
  const round = ROUTINES[mother.routine!];
  if (mother.step < round.length - 1) mother.step += 1;
  else if (mother.routine === 'ice') mother.step = 0;
  else return;
  mother.taskTime = 0;
}

export function stepMother(mother: Mother, errand: Errand, seconds: number, random: () => number, routine: Round | null = null): void {
  if (routine !== mother.routine) {
    const was = mother.routine;
    mother.routine = routine;
    mother.step = 0;
    mother.taskTime = 0;
    if (routine === null && was !== null) {
      // The weather over, the fire is uncovered. What she took in stays in until they are clear of it.
      mother.sheltered = false;
      // Just pegged, the washing is not what she goes to next.
      if (was === 'after') mother.chore = 'washing';
      begin(mother, chooseChore(mother, random), random);
    }
  }
  if (errand !== mother.errand) {
    const was = mother.errand;
    mother.errand = errand;
    mother.errandTime = 0;
    if (errand === null && was !== null && !mother.routine) begin(mother, chooseChore(mother, random), random);
  }
  if (mother.turnDue && !mother.asadoIn && mother.chore !== 'asado' && !WOOD.includes(mother.chore) && mother.errand === null && !mother.routine) begin(mother, 'asado', random);

  const spot = spotFor(mother);
  const task = taskOf(mother);
  const pace = RUNS.includes(mother.errand) || (task && HURRIES.includes(task)) ? RUN : WALK;
  const inside = mother.errand === 'saltenas' || (mother.errand === null && (task ? task === 'indoors' : mother.chore === 'baking'));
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
    if (walking) return;
    // Whatever she was called for, she turns to the sea; to whoever she is handing to; or to the line.
    mother.facing = mother.errand === 'serve' ? SERVING[Math.min(SERVING.length - 1, mother.served)]!.facing : mother.errand === 'hang' ? -1 : 1;
    // Kneeling waits for the turtle.
    if (mother.errand === 'turtle' && !mother.turtleBeached) return;
    mother.errandTime += seconds;
    seeTo(mother);
    return;
  }
  if (walking) return;

  if (task) {
    // Turned to her work: the fire and the sea to her right, the line and the house to her left.
    mother.facing = task === 'bringIn' || task === 'hang' || task === 'indoors' || task === 'shovel' ? -1 : 1;
    work(mother, task, seconds);
    return;
  }

  // At her spot, turned to her work.
  mother.facing = mother.chore === 'fishing' || mother.chore === 'asado' || (mother.chore === 'stoke' && !mother.oven) ? 1 : -1;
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
  if (mother.chore === 'chopping' && mother.time >= CHOP_SECONDS) mother.chopped = true;
  if (mother.time < mother.length) return;
  if (mother.chore === 'stoke') mother.chopped = false;
  begin(mother, mother.chore === 'gather' ? 'stoke' : chooseChore(mother, random), random);
}
