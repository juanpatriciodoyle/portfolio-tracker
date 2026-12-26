/**
 * Hurricane: a waterspout crossing the sea. It touches down and lifts again; wait for it to lift and slip under it. The
 * light shows whether it touches.
 */
import { towards } from '../math';
import { emptySlot, freeSlot, release, retire, type Passing, type Slot } from './passing';

export interface Spout extends Slot {
  time: number;
  /** 0 on the water, 1 off it. */
  lift: number;
}

export const SPOUT = { first: 1.5, every: 7.5, spread: 3, ahead: 13, speed: 0.6, down: 2.2, up: 2.4, ease: 0.3, reach: 0.9 } as const;

export const newSpout = (): Spout => ({ ...emptySlot(), time: 0, lift: 0 });

/** Born somewhere in its round of touching and lifting, so that nobody can count on finding it lifted. */
export function twist(spout: Spout, x: number, random: () => number): void {
  if (!freeSlot([spout])) return;
  const time = random() * (SPOUT.down + SPOUT.up);
  Object.assign(spout, { x, on: true, off: 0, spent: false, lit: false, time, lift: time > SPOUT.down ? 1 : 0 });
}

export function stepSpout(spout: Spout, passing: Passing): void {
  const { seconds } = passing;
  release(spout, seconds);
  if (!spout.on) return;
  spout.time += seconds;
  spout.x -= passing.way * SPOUT.speed * seconds;
  spout.lift = towards(spout.lift, spout.time % (SPOUT.down + SPOUT.up) > SPOUT.down ? 1 : 0, seconds / SPOUT.ease);
  spout.lit = passing.lit(spout.x, 0.4, 0.9);
  if (!spout.spent && spout.lift < 0.5 && Math.abs(spout.x - passing.x) < SPOUT.reach) {
    spout.spent = true;
    passing.hurt('blow', passing.x, 0.6);
  }
  if ((spout.x - passing.x) * passing.way < -5) retire(spout);
}
