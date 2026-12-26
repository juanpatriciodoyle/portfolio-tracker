/**
 * Ice: an orca hunting under it. Its shadow follows the boat; then the ice cracks where they are and it breaks through.
 * Keeping speed leaves it behind, and light on its shadow drives it off for a while.
 */
import { towards } from '../math';
import type { Passing } from './passing';

export type OrcaMode = 'away' | 'stalk' | 'warn' | 'breach' | 'dive';

export interface Orca {
  mode: OrcaMode;
  time: number;
  x: number;
  y: number;
  /** Where it means to break through. */
  spot: number;
  light: number;
  lit: boolean;
  struck: boolean;
}

export const ORCA = {
  first: 3,
  every: 5.5,
  spread: 2,
  /** Seconds the ice cracks before it comes through, and seconds out of the water. */
  warn: 1.35,
  breach: 1.2,
  reach: 1.5,
  clear: 0.6,
  light: 0.6,
  rest: 6,
  depth: -2.3,
  away: -6,
} as const;

export const newOrca = (): Orca => ({ mode: 'away', time: 0, x: 0, y: ORCA.away, spot: 0, light: 0, lit: false, struck: false });

function enter(orca: Orca, mode: OrcaMode): void {
  orca.mode = mode;
  orca.time = 0;
}

/** It goes: the ice is behind them. */
export function leave(orca: Orca, seconds: number): void {
  if (orca.mode !== 'away') enter(orca, 'away');
  orca.lit = false;
  orca.y = towards(orca.y, ORCA.away, 4 * seconds);
  orca.time += seconds;
}

export function stepOrca(orca: Orca, passing: Passing): void {
  const { seconds, way } = passing;
  orca.time += seconds;
  if (orca.mode === 'away') {
    orca.y = towards(orca.y, ORCA.away, 4 * seconds);
    if (orca.time >= ORCA.first) {
      enter(orca, 'stalk');
      orca.x = passing.x - way * 9;
      orca.spot = ORCA.every + passing.random() * ORCA.spread;
    }
    return;
  }
  orca.lit = orca.mode !== 'breach' && passing.lit(orca.x, -0.3, 1.2);
  if (orca.mode === 'stalk') {
    orca.x = towards(orca.x, passing.x - way * 1.4, (Math.abs(passing.vx) + 2.5) * seconds);
    orca.y = towards(orca.y, ORCA.depth, 3 * seconds);
  }
  if (orca.mode === 'stalk' || orca.mode === 'warn') {
    orca.light = orca.lit ? orca.light + seconds : Math.max(0, orca.light - seconds * 0.6);
    if (orca.light >= ORCA.light) {
      orca.light = 0;
      enter(orca, 'dive');
      return;
    }
  }
  if (orca.mode === 'stalk' && orca.time >= orca.spot) {
    orca.spot = passing.x + passing.vx * 0.25;
    enter(orca, 'warn');
  } else if (orca.mode === 'warn') {
    orca.x = towards(orca.x, orca.spot, 6 * seconds);
    orca.y = towards(orca.y, -1.2, 2 * seconds);
    if (orca.time >= ORCA.warn) {
      enter(orca, 'breach');
      orca.struck = false;
    }
  } else if (orca.mode === 'breach') {
    const part = Math.min(1, orca.time / ORCA.breach);
    // Up through the ice and back, head first.
    orca.y = -1.2 + Math.sin(Math.PI * part) * 2.2 - part * 1.1;
    if (!orca.struck && part >= 0.28) {
      orca.struck = true;
      if (Math.abs(passing.x - orca.x) < ORCA.reach && passing.air < ORCA.clear) passing.hurt('bite', passing.x, 0);
    }
    if (part >= 1) {
      enter(orca, 'stalk');
      orca.spot = ORCA.every + passing.random() * ORCA.spread;
    }
  } else if (orca.mode === 'dive') {
    orca.x -= way * 3 * seconds;
    orca.y = towards(orca.y, ORCA.away, 3 * seconds);
    if (orca.time >= ORCA.rest) {
      enter(orca, 'stalk');
      orca.x = passing.x - way * 9;
      orca.spot = ORCA.every + passing.random() * ORCA.spread;
    }
  }
}
