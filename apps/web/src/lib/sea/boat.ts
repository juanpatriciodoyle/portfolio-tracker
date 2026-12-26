/** The boat as the rules know it: where it is, how fast, and whether it is in the air. */
import { clamp } from './math';

export const BOAT = {
  length: 4.6,
  /** Metres a second with the sail up, and with it lowered. */
  speed: 3.3,
  lowered: 1.1,
  accel: 5.5,
  /** A hop: the hull dips, leaps, falls back and settles. */
  crouch: 0.1,
  leap: 6.4,
  gravity: 14.5,
  settle: 0.22,
  /** How high the hull must be to pass over a pair of jaws, in metres. */
  clear: 0.75,
} as const;

export type HopStage = 'none' | 'crouch' | 'air' | 'settle';

export interface Boat {
  x: number;
  vx: number;
  /** Height above the water from a hop, and how fast that changes. */
  air: number;
  vy: number;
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

export const newBoat = (x: number): Boat => ({ x, vx: 0, air: 0, vy: 0, hop: 'none', hopTime: 0, facing: 1, lowered: false });

export interface BoatNews {
  leapt: boolean;
  splashed: boolean;
}

export function stepBoat(boat: Boat, helm: Helm, seconds: number, from: number, to: number): BoatNews {
  const news: BoatNews = { leapt: false, splashed: false };
  boat.lowered = helm.lower;
  const top = helm.lower ? BOAT.lowered : BOAT.speed;
  const wanted = helm.target === null ? helm.drive * top : clamp((helm.target - boat.x) * 1.7, -top, top);
  // In the air there is nothing to push against.
  if (boat.hop !== 'air') boat.vx += clamp((wanted - boat.vx) * 3.2, -BOAT.accel, BOAT.accel) * seconds;
  boat.x += boat.vx * seconds;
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
