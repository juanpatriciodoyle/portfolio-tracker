/** The boat as the rules know it: where it is, how fast, and whether it is in the air. */
import { clamp, lerp } from './math';

export const BOAT = {
  length: 4.6,
  /** Metres a second with the sail up, and with it lowered. */
  speed: 3.3,
  lowered: 1.1,
  accel: 5.5,
  /** Towed on skis over the ice: a little faster, and slow to start and to stop. */
  ice: { speed: 4, accel: 2.6 },
  /** A hop: the hull dips, leaps, falls back and settles. */
  crouch: 0.1,
  leap: 6.4,
  gravity: 14.5,
  settle: 0.22,
  /** How high the hull must be to pass over a pair of jaws, in metres. */
  clear: 0.75,
  /** A move made at the last instant carries it on this much faster, for this long. */
  surge: { speed: 1.8, seconds: 1 },
} as const;

export type HopStage = 'none' | 'crouch' | 'air' | 'settle';

export interface Boat {
  x: number;
  vx: number;
  /** Height above the water from a hop, and how fast that changes. */
  air: number;
  vy: number;
  /** How high something has lifted it besides (a whale), and the seconds a surge still carries it on. */
  lift: number;
  surge: number;
  hop: HopStage;
  hopTime: number;
  /** 1 faces the island, -1 faces home. */
  facing: 1 | -1;
  lowered: boolean;
}

/** What the person at the tiller asks for. */
export interface Helm {
  /** Sailing with the keys. */
  drive: -1 | 0 | 1;
  /** Sailing with the mouse: the place to make for, in metres. */
  target: number | null;
  /** A hop, asked for on this step only. */
  hop: boolean;
  lower: boolean;
}

export const newBoat = (x: number): Boat => ({ x, vx: 0, air: 0, vy: 0, lift: 0, surge: 0, hop: 'none', hopTime: 0, facing: 1, lowered: false });

export interface BoatNews {
  leapt: boolean;
  splashed: boolean;
}

/** What the sea does to the boat besides carrying it: a current or a gust (m/s), and how frozen it is (0 to 1). */
export interface Going {
  push: number;
  ice: number;
}

export const OPEN_WATER: Going = { push: 0, ice: 0 };

/** Seconds until a hop under way is over, and another could be made; 0 when none is. */
export function hopLeft(boat: Boat): number {
  if (boat.hop === 'none') return 0;
  if (boat.hop === 'settle') return Math.max(0, BOAT.settle - boat.hopTime);
  if (boat.hop === 'crouch') return Math.max(0, BOAT.crouch - boat.hopTime) + (2 * BOAT.leap) / BOAT.gravity + BOAT.settle;
  return (boat.vy + Math.sqrt(boat.vy ** 2 + 2 * BOAT.gravity * Math.max(0, boat.air))) / BOAT.gravity + BOAT.settle;
}

export function stepBoat(boat: Boat, helm: Helm, seconds: number, from: number, to: number, going: Going = OPEN_WATER): BoatNews {
  const news: BoatNews = { leapt: false, splashed: false };
  boat.lowered = helm.lower;
  const top = helm.lower ? BOAT.lowered : lerp(BOAT.speed, BOAT.ice.speed, going.ice);
  const accel = lerp(BOAT.accel, BOAT.ice.accel, going.ice);
  const wanted = helm.target === null ? helm.drive * top : clamp((helm.target - boat.x) * 1.7, -top, top);
  // In the air there is nothing to push against.
  if (boat.hop !== 'air') boat.vx += clamp((wanted - boat.vx) * 3.2, -accel, accel) * seconds;
  const surging = boat.surge > 0 ? BOAT.surge.speed * boat.facing : 0;
  boat.surge = Math.max(0, boat.surge - seconds);
  boat.x += (boat.vx + going.push + surging) * seconds;
  if (boat.x <= from) {
    boat.x = from;
    boat.vx = Math.max(0, boat.vx);
  } else if (boat.x >= to) {
    boat.x = to;
    boat.vx = Math.min(0, boat.vx);
  }
  if (boat.vx > 0.35) boat.facing = 1;
  else if (boat.vx < -0.35) boat.facing = -1;

  if (helm.hop && boat.hop === 'none') {
    boat.hop = 'crouch';
    boat.hopTime = 0;
  }
  boat.hopTime += seconds;
  if (boat.hop === 'crouch' && boat.hopTime >= BOAT.crouch) {
    boat.hop = 'air';
    boat.vy = BOAT.leap;
    news.leapt = true;
  }
  if (boat.hop === 'air') {
    boat.vy -= BOAT.gravity * seconds;
    boat.air += boat.vy * seconds;
    if (boat.air <= 0 && boat.vy < 0) {
      boat.air = 0;
      boat.hop = 'settle';
      boat.hopTime = 0;
      news.splashed = true;
    }
  } else if (boat.hop === 'settle' && boat.hopTime >= BOAT.settle) {
    boat.hop = 'none';
  }
  return news;
}
