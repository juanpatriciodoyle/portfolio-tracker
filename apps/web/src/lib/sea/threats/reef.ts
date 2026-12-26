/**
 * Low tide: the sea drops and reefs stand just under it, seen only when a light falls on them. Sailing onto one hurts;
 * a hop takes the hull over, and creeping with the sail down only scrapes.
 */
import { emptySlot, passed, release, type Passing, type Slot } from './passing';

export type Reef = Slot;

export const REEF = { count: 3, first: 8, apart: 9, jitter: 1.6, clear: 0.45, creep: 1.4 } as const;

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
    if (!reef.spent && passed(reef.x, reef.x, passing.was, passing.x)) {
      reef.spent = true;
      if (passing.air < REEF.clear && Math.abs(passing.vx) > REEF.creep) passing.hurt('blow', reef.x, -0.6);
    }
  }
}
