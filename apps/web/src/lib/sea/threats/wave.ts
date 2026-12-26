/**
 * Big waves: walls of water rolling at the boat. Some only lift it; some lean over and break. A breaking one must be
 * hopped at its crest, or met with the sail down, holding on. Light shines through the thin top of one about to break.
 */
import { RIDGES, type Ridge } from '../water';
import { smooth } from '../math';
import { passed, type Passing } from './passing';

export interface Wave extends Ridge {
  on: boolean;
  /** Seconds since it rose. */
  age: number;
  breaking: boolean;
  spent: boolean;
  lit: boolean;
}

export const WAVE = {
  /** Seconds between two, and how much longer the dice can make it. */
  every: 3.8,
  spread: 1.4,
  /** How far ahead one rises, how fast it rolls and how long it takes to stand up. */
  ahead: 13,
  speed: 2.1,
  grow: 1.5,
  /** The height of one that breaks, and of one that only rolls. */
  height: 1.25,
  roller: 0.75,
  /** The hull this high in the air goes over the crest. */
  clear: 0.45,
} as const;

export const newWaves = (): Wave[] => Array.from({ length: RIDGES }, () => ({ x: 0, height: 0, face: -1, on: false, age: 9, breaking: false, spent: false, lit: false }));

/** Raises another at `x`, rolling towards the boat of a crossing going `way`. */
export function raise(waves: Wave[], x: number, way: 1 | -1, random: () => number): void {
  const wave = waves.find((each) => !each.on && each.height === 0);
  if (wave) Object.assign(wave, { x, face: -way, on: true, age: 0, breaking: random() < 0.6, spent: false, lit: false });
}

export function stepWaves(waves: Wave[], passing: Passing, strength: number): void {
  const { seconds } = passing;
  for (const wave of waves) {
    if (!wave.on) {
      wave.height = Math.max(0, wave.height - 1.4 * seconds);
      wave.lit = false;
      continue;
    }
    const was = wave.x;
    wave.age += seconds;
    wave.x += wave.face * WAVE.speed * seconds;
    wave.height = (wave.breaking ? WAVE.height : WAVE.roller) * strength * smooth(0, WAVE.grow, wave.age);
    wave.lit = passing.lit(wave.x, wave.height * 0.8, 0.9);
    if (!wave.spent && passed(was, wave.x, passing.was, passing.x)) {
      wave.spent = true;
      if (wave.breaking && wave.height > 0.6 && !passing.lowered && passing.air < WAVE.clear) passing.hurt('blow', passing.x, 0.3);
    }
    // Gone by, it sinks back into the sea.
    if ((wave.x - passing.x) * wave.face > 5) wave.on = false;
  }
}
