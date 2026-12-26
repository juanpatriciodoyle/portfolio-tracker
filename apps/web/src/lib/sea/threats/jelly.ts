/**
 * High tide: jellyfish rising in columns out of the deep. Their glow shows them coming; risen, they sting whoever sails
 * through them. A hop goes over, and light held on them sends them down again.
 */
import { towards } from '../math';
import { emptySlot, freeSlot, passed, release, retire, type Passing, type Slot } from './passing';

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
  every: 5.2,
  spread: 2,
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
  clear: 0.45,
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
    if (!jelly.spent && passed(jelly.x, jelly.x, passing.was, passing.x) && jelly.y > JELLY.stings) {
      jelly.spent = true;
      if (passing.air < JELLY.clear) passing.hurt('blow', jelly.x, 0);
    }
    if ((jelly.x - passing.x) * passing.way < -6) retire(jelly);
  }
}
