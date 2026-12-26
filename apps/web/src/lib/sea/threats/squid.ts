/**
 * Hurricane, on the way home: the giant squid. Its arms rise beside the boat and slap down on it; light burns them back.
 * After three it shows its eye below, and light held on that sends it away for good. No arm comes while the lantern is
 * out, and one that was rising sinks back.
 */
import { towards } from '../math';
import type { Passing } from './passing';

export type ArmMode = 'off' | 'rise' | 'slap' | 'back';

export interface Arm {
  mode: ArmMode;
  time: number;
  /** Where it rises, along from the boat. */
  offset: number;
  light: number;
  lit: boolean;
  struck: boolean;
}

export type SquidMode = 'away' | 'deep' | 'arms' | 'eye' | 'leave' | 'gone';

export interface Squid {
  mode: SquidMode;
  time: number;
  x: number;
  arms: Arm[];
  /** Arms sent so far in this round. */
  sent: number;
  /** Seconds of light on its eye. */
  eye: number;
  lit: boolean;
}

export const SQUID = {
  count: 3,
  arrives: 2,
  /** Seconds its shadow shows before the first arm, and between one arm and the next. */
  deep: 1.8,
  every: 2.6,
  rise: 1.9,
  slap: 0.5,
  back: 0.9,
  light: 0.6,
  eye: 1,
  stare: 7,
  depth: -2.9,
} as const;

const newArm = (): Arm => ({ mode: 'off', time: 9, offset: 0, light: 0, lit: false, struck: false });

export const newSquid = (): Squid => ({ mode: 'away', time: 0, x: 0, arms: Array.from({ length: SQUID.count }, newArm), sent: 0, eye: 0, lit: false });

function enter(squid: Squid, mode: SquidMode): void {
  squid.mode = mode;
  squid.time = 0;
}

/** Sends it off: the eye burnt, or the shore reached. */
export function banish(squid: Squid): void {
  if (squid.mode !== 'away' && squid.mode !== 'gone' && squid.mode !== 'leave') enter(squid, 'leave');
}

/** Where an arm rises, beside the boat. */
export const armAt = (squid: Squid, arm: Arm): number => squid.x + arm.offset;

function stepArm(arm: Arm, squid: Squid, passing: Passing): void {
  const { seconds } = passing;
  arm.time += seconds;
  if (arm.mode === 'off') return;
  arm.lit = arm.mode !== 'back' && passing.lit(armAt(squid, arm), 1.1, 0.6);
  if (arm.mode === 'rise') {
    arm.light = arm.lit ? arm.light + seconds : Math.max(0, arm.light - seconds * 0.6);
    if (arm.light >= SQUID.light || squid.mode === 'leave' || passing.dark) Object.assign(arm, { mode: 'back', time: 0 });
    else if (arm.time >= SQUID.rise) Object.assign(arm, { mode: 'slap', time: 0, struck: false });
  } else if (arm.mode === 'slap') {
    if (!arm.struck && arm.time >= SQUID.slap * 0.6) {
      arm.struck = true;
      passing.hurt('blow', passing.x, 0.6);
    }
    if (arm.time >= SQUID.slap) Object.assign(arm, { mode: 'back', time: 0 });
  } else if (arm.time >= SQUID.back) {
    arm.mode = 'off';
  }
}

export function stepSquid(squid: Squid, passing: Passing): void {
  const { seconds } = passing;
  squid.time += seconds;
  // It keeps under the boat, and its arms with it.
  if (squid.mode === 'away' || squid.mode === 'gone') squid.x = passing.x;
  else squid.x = towards(squid.x, passing.x, (Math.abs(passing.vx) + 0.6) * seconds);
  for (const arm of squid.arms) stepArm(arm, squid, passing);
  squid.lit = squid.mode === 'eye' && passing.lit(squid.x, SQUID.depth, 1);

  if (squid.mode === 'away') {
    if (squid.time >= SQUID.arrives) enter(squid, 'deep');
  } else if (squid.mode === 'deep') {
    if (squid.time >= SQUID.deep) {
      enter(squid, 'arms');
      squid.sent = 0;
      squid.time = SQUID.every;
    }
  } else if (squid.mode === 'arms') {
    const free = squid.arms.find((arm) => arm.mode === 'off');
    if (free && squid.sent < SQUID.count && squid.time >= SQUID.every && !passing.dark) {
      const side = squid.sent % 2 ? -1 : 1;
      Object.assign(free, { mode: 'rise', time: 0, offset: side * (1.5 + passing.random() * 0.8), light: 0, lit: false, struck: false });
      squid.sent += 1;
      squid.time = 0;
    }
    if (squid.sent >= SQUID.count && squid.arms.every((arm) => arm.mode === 'off')) {
      enter(squid, 'eye');
      squid.eye = 0;
    }
  } else if (squid.mode === 'eye') {
    squid.eye = squid.lit ? squid.eye + seconds : Math.max(0, squid.eye - seconds * 0.5);
    if (squid.eye >= SQUID.eye) enter(squid, 'leave');
    else if (squid.time >= SQUID.stare) {
      enter(squid, 'arms');
      squid.sent = 0;
    }
  } else if (squid.mode === 'leave' && squid.time >= 2) {
    enter(squid, 'gone');
  }
}
