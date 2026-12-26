/**
 * Low tide: a wreck's chain catches the boat, and he goes down to free it with the tank, mask and fins that lie in it.
 * Under the water he swims, holds his torch and kicks away; the girls pull him up on a rope. Pure: the way he is
 * steered and the time are given.
 */
import { clamp, lerp, smooth, towards } from './math';
import { emptySlot, type Slot } from './threats/passing';

export interface Wreck extends Slot {
  caught: boolean;
  freed: boolean;
  /** Which way they were going when it was laid: its chain is snagged on that side. */
  way: 1 | -1;
}

/** How far ahead of where the tide went out it lies. */
export const WRECK = { after: 40 } as const;

export const newWreck = (): Wreck => ({ ...emptySlot(), caught: false, freed: false, way: 1 });

export type DiveStage = 'none' | 'gear' | 'over' | 'swim' | 'haul';

export interface Dive {
  stage: DiveStage;
  /** Seconds in this stage. */
  time: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** Seconds of air left. */
  air: number;
  /** Seconds since his last kick. */
  kicked: number;
  /** How far the chain is worked free, 0 to 1. */
  freeing: number;
  /** Where his torch points. */
  aim: number;
  /** Seconds until a shark comes for him, while he is below. */
  prowl: number;
  /** Where he was as they began to pull. */
  from: { x: number; y: number };
  /** Which way they were going when the chain caught. */
  way: 1 | -1;
}

export const DIVE = {
  gear: 1.6,
  over: 0.9,
  haul: 2.2,
  air: 30,
  speed: 2.3,
  accel: 8,
  kick: 5.5,
  rest: 1.1,
  /** Seconds working at the chain, and how close he must be. */
  free: 1.6,
  reach: 0.85,
  /** Where the chain is snagged, along from the wreck and down. */
  snag: { dx: 1.4, y: -4.4 },
  /** How far from the boat the rope lets him go. */
  tether: 6.5,
  floor: -5.4,
  /** How far under the surface he stays. */
  shallow: 0.6,
  prowl: 3.5,
} as const;

export const newDive = (): Dive => ({ stage: 'none', time: 0, x: 0, y: 0, vx: 0, vy: 0, air: DIVE.air, kicked: DIVE.rest, freeing: 0, aim: -1.2, prowl: DIVE.prowl, from: { x: 0, y: 0 }, way: 1 });

export const snagAt = (wreck: Wreck, way: 1 | -1): { x: number; y: number } => ({ x: wreck.x + way * DIVE.snag.dx, y: DIVE.snag.y });

/** Where the boat lies, held: which way it was going and how low the water is. */
export interface Held {
  boatX: number;
  way: 1 | -1;
  tide: number;
}

/** Where he goes over the side, and is pulled back in. */
export const sideOf = ({ boatX, way, tide }: Held): { x: number; y: number } => ({ x: boatX - way * 0.6, y: tide + 0.55 });

function enter(dive: Dive, stage: DiveStage): void {
  dive.stage = stage;
  dive.time = 0;
}

export function startDive(dive: Dive, held: Held): void {
  Object.assign(dive, newDive(), sideOf(held), { way: held.way });
  enter(dive, 'gear');
}

/** The girls pull on the rope. */
export function haul(dive: Dive): void {
  if (dive.stage === 'none' || dive.stage === 'haul') return;
  dive.from = { x: dive.x, y: dive.y };
  dive.vx = dive.vy = 0;
  enter(dive, 'haul');
}

/** How he is steered: with keys, or towards a place; and a kick. */
export interface Swim {
  drive: -1 | 0 | 1;
  rise: -1 | 0 | 1;
  to: { x: number; y: number } | null;
  kick: boolean;
}

export type DiveNews = 'splash' | 'freed' | 'gasp' | 'surface' | null;

export function stepDive(dive: Dive, wreck: Wreck, swim: Swim, held: Held, seconds: number): DiveNews {
  const side = sideOf(held);
  dive.time += seconds;
  if (dive.stage === 'gear') {
    Object.assign(dive, side);
    if (dive.time >= DIVE.gear) {
      enter(dive, 'over');
    }
  } else if (dive.stage === 'over') {
    const before = dive.y;
    const part = Math.min(1, dive.time / DIVE.over);
    dive.x = side.x - held.way * 0.4 * part;
    // Up off the gunwale and down into the water.
    dive.y = lerp(side.y, held.tide - 1.3, part * part) + Math.sin(Math.PI * part) * 0.5;
    if (part >= 1) enter(dive, 'swim');
    if (before > held.tide && dive.y <= held.tide) return 'splash';
  } else if (dive.stage === 'swim') {
    move(dive, swim, held, seconds);
    dive.air = Math.max(0, dive.air - seconds);
    const snag = snagAt(wreck, held.way);
    const working = Math.hypot(dive.x - snag.x, dive.y - snag.y) < DIVE.reach;
    dive.freeing = working ? Math.min(1, dive.freeing + seconds / DIVE.free) : Math.max(0, dive.freeing - seconds * 0.3);
    if (dive.freeing >= 1) {
      haul(dive);
      return 'freed';
    }
    if (dive.air === 0) {
      dive.freeing = 1;
      haul(dive);
      return 'gasp';
    }
  } else if (dive.stage === 'haul') {
    const part = smooth(0, 1, dive.time / DIVE.haul);
    dive.x = lerp(dive.from.x, side.x, part);
    dive.y = lerp(dive.from.y, side.y, part);
    if (dive.time >= DIVE.haul) {
      enter(dive, 'none');
      return 'surface';
    }
  }
  return null;
}

function move(dive: Dive, swim: Swim, held: Held, seconds: number): void {
  let wantX = 0;
  let wantY = 0;
  if (swim.drive !== 0 || swim.rise !== 0) {
    const scale = swim.drive !== 0 && swim.rise !== 0 ? Math.SQRT1_2 : 1;
    wantX = swim.drive * DIVE.speed * scale;
    wantY = swim.rise * DIVE.speed * scale;
  } else if (swim.to) {
    const [dx, dy] = [swim.to.x - dive.x, swim.to.y - dive.y];
    const far = Math.hypot(dx, dy);
    if (far > 0.05) {
      const pace = Math.min(DIVE.speed, far * 2.5);
      wantX = (dx / far) * pace;
      wantY = (dy / far) * pace;
    }
  }
  dive.vx = towards(dive.vx, wantX, DIVE.accel * seconds);
  dive.vy = towards(dive.vy, wantY, DIVE.accel * seconds);
  dive.kicked += seconds;
  if (swim.kick && dive.kicked >= DIVE.rest) {
    const far = Math.hypot(wantX, wantY);
    dive.vx += far > 0.1 ? (wantX / far) * DIVE.kick : 0;
    dive.vy += far > 0.1 ? (wantY / far) * DIVE.kick : DIVE.kick;
    dive.kicked = 0;
  }
  dive.x = clamp(dive.x + dive.vx * seconds, held.boatX - DIVE.tether, held.boatX + DIVE.tether);
  dive.y = clamp(dive.y + dive.vy * seconds, DIVE.floor, held.tide - DIVE.shallow);
}
