/**
 * Low tide: the sea breathes. The rocks stick out as it draws back and are covered as it swells again. Touching one
 * anywhere along the hull while it shows hurts, so wait, then cross while they are under. No hop clears one: a hop is
 * over long before the hull has passed it.
 */
import { HULL } from '../hull';
import { emptySlot, release, type Passing, type Slot } from './passing';

export type Reef = Slot;

export const REEF = {
  count: 3,
  first: 11,
  apart: 9,
  jitter: 1.6,
  /** Where its tip stands, and the water under which it shows. */
  tip: -0.85,
  shows: -0.7,
  /** How near its middle the hull must be to touch it, and the height a hop must have to be over it. */
  reach: HULL.half + 0.25,
  clear: 0.5,
} as const;

export const newReefs = (): Reef[] => Array.from({ length: REEF.count }, emptySlot);

/** Lays them ahead of the boat, as the tide goes out. */
export function layReefs(reefs: Reef[], from: number, way: 1 | -1, random: () => number): void {
  reefs.forEach((reef, index) => Object.assign(reef, { x: from + way * (REEF.first + index * REEF.apart + (random() - 0.5) * REEF.jitter), on: true, off: 0, spent: false, lit: false }));
}

export function stepReefs(reefs: Reef[], passing: Passing): void {
  for (const reef of reefs) {
    release(reef, passing.seconds);
    if (!reef.on) continue;
    reef.lit = passing.lit(reef.x, -0.9, 0.8);
    if (reef.spent) continue;
    if (passing.tide < REEF.shows && Math.abs(reef.x - passing.x) < REEF.reach && passing.air < REEF.clear) {
      reef.spent = true;
      passing.hurt('blow', reef.x, -0.6);
    } else if ((reef.x - passing.x) * passing.way < -REEF.reach) reef.spent = true;
  }
}
