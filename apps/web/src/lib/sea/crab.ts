/**
 * The one crab on the sea bed. It walks sideways along under the boat, scurrying when left behind, and when a light finds
 * it, it stops and lifts its claws.
 */
import { clamp, towards } from './math';

export interface Crab {
  x: number;
  /** Which way it last went, and whether it is going. */
  way: 1 | -1;
  walking: boolean;
  /** Seconds left holding its claws up. */
  posed: number;
}

export const CRAB = {
  /** Its walk, and its scurry: the further behind, the faster, so that it stays in sight under a boat in full sail. */
  speed: 0.9,
  scurry: 3.8,
  hurry: 0.7,
  /** Behind the boat, and how far off it may stay before it follows. */
  lag: 1.5,
  slack: 1.2,
  /** How long it holds its claws up once the light has left it. */
  pose: 1.2,
  z: 0.3,
  radius: 0.6,
} as const;

export const newCrab = (x = 0): Crab => ({ x, way: 1, walking: false, posed: 0 });

export function stepCrab(crab: Crab, boatX: number, lit: boolean, seconds: number): void {
  if (lit) crab.posed = CRAB.pose;
  else crab.posed = Math.max(0, crab.posed - seconds);
  const goal = boatX - CRAB.lag;
  crab.walking = crab.posed === 0 && Math.abs(goal - crab.x) > (crab.walking ? 0.05 : CRAB.slack);
  if (!crab.walking) return;
  crab.way = goal > crab.x ? 1 : -1;
  crab.x = towards(crab.x, goal, clamp(Math.abs(goal - crab.x) * CRAB.hurry, CRAB.speed, CRAB.scurry) * seconds);
}
