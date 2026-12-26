/**
 * High tide: jellyfish rising in columns out of the deep, barring the way. Their glow shows them coming; risen, they
 * sting whoever sails into one, at the bow. Light held on them sends them down again, or they sink by themselves.
 */
import { HULL } from '../hull';
import { towards } from '../math';
import { emptySlot, freeSlot, release, retire, type Passing, type Slot } from './passing';

export type JellyMode = 'down' | 'rise' | 'up' | 'sink';

export interface Jelly extends Slot {
  mode: JellyMode;
  /** Seconds in this mode. */
  time: number;
  /** The top of the column. */
  y: number;
  /** Seconds of light it has taken. */
  light: number;
}

export const JELLY = {
  count: 3,
  every: 5.4,
  spread: 1.8,
  ahead: 9.5,
  /** Seconds to rise, to stay up, to sink and to wait below; far longer once light has sent it down. */
  rise: 2.2,
  stay: 3.4,
  sink: 1.2,
  rest: 1.6,
  sunk: 6,
  deep: -4.4,
  top: -0.25,
  /** The column reaches this high before it can sting. */
  stings: -0.8,
  light: 0.45,
  clear: 0.5,
  /** How near its middle the hull must be to meet it. */
  reach: HULL.half + 0.2,
} as const;

export const newJellies = (): Jelly[] => Array.from({ length: JELLY.count }, () => ({ ...emptySlot(), mode: 'down', time: 0, y: JELLY.deep, light: 0 }));

export function swarm(jellies: Jelly[], x: number): void {
  const jelly = freeSlot(jellies);
  if (jelly) Object.assign(jelly, { x, on: true, off: 0, spent: false, lit: false, mode: 'rise', time: 0, y: JELLY.deep, light: 0 });
}

function enter(jelly: Jelly, mode: JellyMode): void {
  jelly.mode = mode;
  jelly.time = 0;
}

export function stepJellies(jellies: Jelly[], passing: Passing): void {
  const { seconds } = passing;
  for (const jelly of jellies) {
    release(jelly, seconds);
    if (!jelly.on) {
      jelly.y = towards(jelly.y, JELLY.deep, 3 * seconds);
      continue;
    }
    jelly.time += seconds;
    const span = JELLY.top - JELLY.deep;
    jelly.lit = passing.lit(jelly.x, Math.min(jelly.y, -0.2), 0.8);
    if (jelly.lit && (jelly.mode === 'rise' || jelly.mode === 'up')) jelly.light += seconds;
    else jelly.light = Math.max(0, jelly.light - seconds * 0.6);
    if (jelly.light >= JELLY.light) {
      jelly.light = 0;
      enter(jelly, 'sink');
      jelly.time = -JELLY.sunk;
    }
    if (jelly.mode === 'rise') {
      jelly.y = towards(jelly.y, JELLY.top, (span / JELLY.rise) * seconds);
      if (jelly.y >= JELLY.top) enter(jelly, 'up');
    } else if (jelly.mode === 'up') {
      if (jelly.time >= JELLY.stay) enter(jelly, 'sink');
    } else if (jelly.mode === 'sink') {
      jelly.y = towards(jelly.y, JELLY.deep, (span / JELLY.sink) * seconds);
      if (jelly.y <= JELLY.deep && jelly.time >= 0) enter(jelly, 'down');
    } else if (jelly.time >= JELLY.rest) enter(jelly, 'rise');
    if (!jelly.spent && jelly.y > JELLY.stings && Math.abs(jelly.x - passing.x) < JELLY.reach && passing.air < JELLY.clear) {
      jelly.spent = true;
      passing.hurt('blow', jelly.x, 0);
    }
    if ((jelly.x - passing.x) * passing.way < -6) retire(jelly);
  }
}
