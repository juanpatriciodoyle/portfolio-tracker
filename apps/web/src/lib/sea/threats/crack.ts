/**
 * Ice: cracks opening ahead of the skis, their thin ice glowing blue where a light falls. He skis ahead towing the
 * boat, which bridges them: he is the one to jump them, or go through.
 */
import { towards } from '../math';
import { emptySlot, freeSlot, passed, release, retire, type Passing, type Slot } from './passing';

export interface Crack extends Slot {
  /** How far it has opened, 0 to 1. */
  open: number;
}

/** How far ahead of the boat he skis. */
export const SKI = { ahead: 2.8 } as const;

export const CRACK = { count: 3, every: 4, spread: 1.5, ahead: 12, opens: 1.7, near: 4, clear: 0.4, wide: 0.9 } as const;

export const newCracks = (): Crack[] => Array.from({ length: CRACK.count }, () => ({ ...emptySlot(), open: 0 }));

export function split(cracks: Crack[], x: number): void {
  const crack = freeSlot(cracks);
  if (crack) Object.assign(crack, { x, on: true, off: 0, spent: false, lit: false, open: 0 });
}

export function stepCracks(cracks: Crack[], passing: Passing): void {
  const { seconds } = passing;
  for (const crack of cracks) {
    release(crack, seconds);
    if (!crack.on) continue;
    crack.lit = passing.lit(crack.x, 0, 0.9);
    const skier = passing.x + passing.lead;
    const away = Math.abs(crack.x - skier);
    if (away < CRACK.near || away < Math.abs(passing.vx) * CRACK.opens) crack.open = towards(crack.open, 1, seconds * 1.6);
    if (!crack.spent && passed(crack.x, crack.x, passing.was + passing.lead, skier)) {
      crack.spent = true;
      if (passing.lead !== 0 && crack.open > 0.5 && passing.air < CRACK.clear) passing.hurt('blow', crack.x, -0.2);
    }
    if ((crack.x - skier) * passing.way < -10) retire(crack);
  }
}
