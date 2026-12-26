/**
 * The great white. Its fin shows first, then it dives and stalks from below, then it comes up beside the boat for the
 * man. In the dark it is all but unseen. Held on it, light slows it and in the end drives it far off; a tap at the
 * instant of the bite throws it back, and a hop takes the hull out of its reach. When he dives, it hunts him instead.
 * Its place is that of its head; metres, with 0 at the water.
 */
import { BOAT, type Boat } from '../boat';
import { flashing, inBeam, LIGHT, type Lantern, type Point } from '../light';
import { clamp, lerp, smooth, towards } from '../math';

export type SharkMode = 'gone' | 'approach' | 'dive' | 'stalk' | 'lunge' | 'bite' | 'fall' | 'circle' | 'flee';

export interface Shark {
  mode: SharkMode;
  /** Seconds in this mode; in the light it passes slowly. */
  time: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** The side of the boat it comes from and swims back to. */
  side: 1 | -1;
  stalk: number;
  lunge: number;
  fromX: number;
  fromY: number;
  aimX: number;
  /** Seconds of light it has taken. */
  lit: number;
  /** The lantern's light is on it at this moment. */
  inLight: boolean;
  /** How long it keeps its distance before coming back. */
  wait: number;
  /** Came to blood: it wastes no time below. */
  keen: boolean;
  /** What it is after: the boat, or him under the water. */
  prey: 'boat' | 'diver';
  aimY: number;
}

export const SHARK = {
  depth: -3.6,
  /** Swimming with the fin out. */
  surface: -0.66,
  /** How high the head breaks at the bite. */
  bite: 0.5,
  radius: 0.95,
  /** How far from the middle of the boat a bite still lands. */
  reach: 2.6,
  /** The least seconds between two bites: longer than a hop lasts, so that one can always follow another. */
  apart: 1.35,
  /** How fast time passes for it in the light: it grows wary. */
  slowed: 0.65,
  /** How long its jaws stay shut on what they caught. */
  hold: 0.45,
  /** What a flash in the face costs it in time, besides what the light does. */
  stunned: 1,
} as const;

/** How eager it is: how long it stalks, how fast it leaps and how long it circles before coming back. */
export interface Pace {
  stalk: readonly [number, number];
  lunge: readonly [number, number];
  circle: number;
  /** How long the light keeps it away. */
  away: number;
}

export const newShark = (): Shark => ({ mode: 'gone', time: 0, x: 0, y: SHARK.depth, vx: 0, vy: 0, side: 1, stalk: 0, lunge: 1, fromX: 0, fromY: 0, aimX: 0, aimY: 0, lit: 0, inLight: false, wait: 0, keen: false, prey: 'boat' });

function enter(shark: Shark, mode: SharkMode): void {
  shark.mode = mode;
  shark.time = 0;
}

export function arrive(shark: Shark, boatX: number, side: 1 | -1, keen: boolean): void {
  Object.assign(shark, newShark(), { x: boatX + side * 10, y: SHARK.surface - 0.2, side, keen });
  enter(shark, 'approach');
}

/** Which way it leaves: from its side of the boat, but one already coming up beside them goes back the way it came. */
function turnAway(shark: Shark, boatX: number): void {
  if (shark.mode !== 'lunge') shark.side = shark.x >= boatX ? 1 : -1;
}

/** Sends it away, on whichever side of the boat it is. One with its jaws shut, or falling back from the hull, first finishes. */
export function flee(shark: Shark, boatX: number): void {
  if (shark.mode === 'gone' || shark.mode === 'flee' || shark.mode === 'bite' || shark.mode === 'fall') return;
  turnAway(shark, boatX);
  shark.lit = 0;
  enter(shark, 'flee');
}

/** Light drives it back into the deep; it will be back. */
export function driveBack(shark: Shark, boatX: number, wait: number): void {
  turnAway(shark, boatX);
  shark.lit = 0;
  shark.wait = wait;
  enter(shark, 'circle');
}

/** Whether it is hunting: near enough to matter, and not already leaving or falling back. */
export const hunting = (mode: SharkMode): boolean => mode === 'approach' || mode === 'dive' || mode === 'stalk' || mode === 'lunge';

const between = ([low, high]: readonly [number, number], random: () => number) => low + random() * (high - low);

export interface Hunt {
  boat: Boat;
  lantern: Lantern;
  /** Where the lantern hangs. */
  lamp: Point;
  /** Out of both harbours: the shores are always safe. */
  atSea: boolean;
  pace: Pace;
  /** Seconds until each bite already on its way, negative for one just made. */
  coming: number[];
  /** The hull came down on the water on this step. */
  splashed: boolean;
  /** How high the water stands: its depths are measured from there. */
  tide: number;
  random: () => number;
}

/** Where it is, on water that stands `tide` high. */
const onSea = (shark: Shark, tide: number): Point => ({ x: shark.x, y: shark.y + tide });

/** What it did on this step, if anything worth telling. */
export type SharkNews = 'bite' | 'miss' | 'flash' | 'repel' | 'struck' | 'lunge' | null;

function resolve(shark: Shark, { boat, lantern, lamp, pace, tide }: Hunt): SharkNews {
  // The tap at the very instant: it is thrown back and the lantern drinks a third of itself back.
  if (flashing(lantern) && inBeam(lamp, lantern.aim, onSea(shark, tide), SHARK.radius, 2)) {
    lantern.charge = Math.min(LIGHT.full, lantern.charge + LIGHT.reward);
    lantern.sinceFlash = Number.POSITIVE_INFINITY;
    driveBack(shark, boat.x, pace.away + SHARK.stunned);
    return 'flash';
  }
  const missed = boat.air >= BOAT.clear || Math.abs(shark.x - boat.x) > SHARK.reach;
  if (!missed) {
    enter(shark, 'bite');
    return 'bite';
  }
  shark.vy = 1.4;
  enter(shark, 'fall');
  return 'miss';
}

export function stepShark(shark: Shark, hunt: Hunt, seconds: number): SharkNews {
  if (shark.mode === 'gone') {
    shark.inLight = false;
    return null;
  }
  const { boat, lantern, lamp, random, atSea, pace } = hunt;
  const [wasX, wasY] = [shark.x, shark.y];
  let news: SharkNews = null;
  shark.inLight = lantern.shining && inBeam(lamp, lantern.aim, onSea(shark, hunt.tide), SHARK.radius);
  // Wary in the light, it moves and strikes more slowly.
  const tick = shark.inLight && hunting(shark.mode) ? seconds * SHARK.slowed : seconds;
  shark.time += tick;

  if (!atSea && shark.mode !== 'fall') flee(shark, boat.x);

  if (hunting(shark.mode)) {
    if (shark.inLight) shark.lit += seconds;
    else shark.lit = Math.max(0, shark.lit - seconds * 0.6);
    if (shark.lit >= LIGHT.repel) {
      driveBack(shark, boat.x, pace.away);
      news = 'repel';
    }
  }

  const keepingUp = Math.abs(boat.vx);
  switch (shark.mode) {
    case 'approach': {
      const goal = boat.x + shark.side * 1.6;
      shark.x = towards(shark.x, goal, (keepingUp + 5.5) * tick);
      shark.y = towards(shark.y, SHARK.surface, 2 * tick);
      if (Math.abs(shark.x - goal) < 0.3 || shark.time > 3) enter(shark, 'dive');
      break;
    }
    case 'dive': {
      shark.x = towards(shark.x, boat.x + shark.side * 0.9, (keepingUp + 3) * tick);
      shark.y = towards(shark.y, SHARK.depth, 6 * tick);
      if (shark.y <= SHARK.depth + 0.1) {
        shark.stalk = shark.keen ? 0.4 : between(pace.stalk, random);
        shark.keen = false;
        enter(shark, 'stalk');
      }
      break;
    }
    case 'stalk': {
      shark.x = towards(shark.x, boat.x + shark.side * 0.9 + Math.sin(shark.time * 1.7) * 0.4, (keepingUp + 2.5) * tick);
      shark.y = towards(shark.y, SHARK.depth + Math.sin(shark.time * 2.1) * 0.18, 2 * tick);
      if (shark.time >= shark.stalk && atSea) {
        const length = between(pace.lunge, random);
        if (hunt.coming.every((other) => Math.abs(other - length) >= SHARK.apart)) {
          shark.lunge = length;
          shark.fromX = shark.x;
          shark.fromY = shark.y;
          shark.aimX = boat.x;
          hunt.coming.push(length);
          enter(shark, 'lunge');
          news = 'lunge';
        }
      }
      break;
    }
    case 'lunge': {
      const part = Math.min(1, shark.time / shark.lunge);
      // It steers for where the boat will be, then commits.
      if (part < 0.6) shark.aimX = boat.x + clamp(boat.vx, -4, 4) * (shark.lunge - shark.time);
      shark.x = shark.fromX + (shark.aimX - shark.fromX) * smooth(0, 1, part);
      shark.y = shark.fromY + (SHARK.bite - shark.fromY) * part ** 2.1;
      if (part >= 1) news = resolve(shark, hunt);
      break;
    }
    case 'bite': {
      // Holding on, dragged along with the boat, until it lets go.
      shark.x = towards(shark.x, boat.x, (keepingUp + 2) * seconds);
      if (shark.time >= SHARK.hold) {
        shark.vy = 1.4;
        enter(shark, 'fall');
      }
      break;
    }
    case 'fall': {
      shark.vy -= 9 * seconds;
      shark.y += shark.vy * seconds;
      shark.x += shark.side * 1.1 * seconds;
      // Coming down on its head hurts it.
      if (hunt.splashed && shark.time < 0.3 && shark.y > -0.5 && Math.abs(shark.x - boat.x) < 1.9) news = 'struck';
      if (shark.y < -1.7) {
        shark.wait = pace.circle;
        enter(shark, 'circle');
      }
      break;
    }
    case 'circle': {
      shark.x = towards(shark.x, boat.x + shark.side * 6, (keepingUp + 3.5) * seconds);
      shark.y = towards(shark.y, SHARK.depth - 1.1, 3 * seconds);
      if (shark.time >= shark.wait) {
        if (atSea) {
          shark.stalk = between(pace.stalk, random);
          enter(shark, 'stalk');
        } else flee(shark, boat.x);
      }
      break;
    }
    case 'flee': {
      shark.x += shark.side * 6.5 * seconds;
      shark.y = towards(shark.y, -5.5, 4 * seconds);
      if (shark.time >= 1.8) enter(shark, 'gone');
      break;
    }
  }

  shark.vx = (shark.x - wasX) / seconds;
  shark.vy = shark.mode === 'fall' ? shark.vy : (shark.y - wasY) / seconds;
  return news;
}

export const PROWL = {
  /** Where it circles him from, and how long it takes to charge. */
  ring: 3.2,
  charge: 1.2,
  /** Close enough at the end of its charge to take him. */
  grip: 0.9,
  light: 0.6,
  rest: 5,
} as const;

/** What it knows of him below: where he is, and the torch he holds. */
export interface Quarry {
  x: number;
  y: number;
  torch: { on: boolean; aim: number };
  random: () => number;
}

/** It comes for him, from one side, out of the dark. */
export function hunt(shark: Shark, quarry: { x: number; y: number }, side: 1 | -1): void {
  Object.assign(shark, newShark(), { prey: 'diver', side, x: quarry.x + side * 9, y: quarry.y - 0.6 });
  enter(shark, 'approach');
}

/** One step of the shark below, circling him and charging. */
export function prowl(shark: Shark, quarry: Quarry, seconds: number): 'bite' | 'miss' | 'repel' | 'lunge' | null {
  if (shark.mode === 'gone') {
    shark.inLight = false;
    return null;
  }
  const [wasX, wasY] = [shark.x, shark.y];
  shark.time += seconds;
  shark.inLight = quarry.torch.on && inBeam(quarry, quarry.torch.aim, shark, SHARK.radius);
  let news: 'bite' | 'miss' | 'repel' | 'lunge' | null = null;
  const hunting_ = shark.mode === 'approach' || shark.mode === 'stalk' || shark.mode === 'lunge';
  if (hunting_) {
    shark.lit = shark.inLight ? shark.lit + seconds : Math.max(0, shark.lit - seconds * 0.6);
    if (shark.lit >= PROWL.light) {
      driveBack(shark, quarry.x, PROWL.rest);
      news = 'repel';
    }
  }
  const glide = (x: number, y: number, pace: number) => {
    shark.x = towards(shark.x, x, pace * seconds);
    shark.y = towards(shark.y, y, pace * 0.6 * seconds);
  };
  switch (shark.mode) {
    case 'approach':
      glide(quarry.x + shark.side * PROWL.ring, quarry.y - 0.4, 4);
      if (Math.abs(shark.x - quarry.x - shark.side * PROWL.ring) < 0.3 || shark.time > 3) {
        shark.stalk = 1 + quarry.random() * 1.5;
        enter(shark, 'stalk');
      }
      break;
    case 'stalk':
      glide(quarry.x + shark.side * PROWL.ring + Math.sin(shark.time * 1.3) * 0.7, quarry.y - 0.3 + Math.sin(shark.time * 1.9) * 0.5, 3);
      if (shark.time >= shark.stalk) {
        Object.assign(shark, { fromX: shark.x, fromY: shark.y, aimX: quarry.x, aimY: quarry.y, lunge: PROWL.charge });
        enter(shark, 'lunge');
        news = 'lunge';
      }
      break;
    case 'lunge': {
      const part = Math.min(1, shark.time / shark.lunge);
      // It steers at him for the first half, then commits.
      if (part < 0.55) Object.assign(shark, { aimX: quarry.x, aimY: quarry.y });
      shark.x = lerp(shark.fromX, shark.aimX, part * part);
      shark.y = lerp(shark.fromY, shark.aimY, part * part);
      if (part >= 1) {
        const caught = Math.hypot(shark.x - quarry.x, shark.y - quarry.y) < PROWL.grip;
        enter(shark, caught ? 'bite' : 'circle');
        shark.wait = 3;
        news = caught ? 'bite' : 'miss';
      }
      break;
    }
    case 'bite':
      glide(quarry.x, quarry.y, 3);
      if (shark.time >= SHARK.hold) {
        shark.wait = 3.5;
        enter(shark, 'circle');
      }
      break;
    case 'circle':
      glide(quarry.x + shark.side * 6, quarry.y - 0.8, 3.5);
      if (shark.time >= shark.wait) enter(shark, 'approach');
      break;
    case 'flee':
      shark.x += shark.side * 6 * seconds;
      shark.y = towards(shark.y, -5.5, 2 * seconds);
      if (shark.time >= 1.8) enter(shark, 'gone');
      break;
  }
  shark.vx = (shark.x - wasX) / seconds;
  shark.vy = (shark.y - wasY) / seconds;
  return news;
}
