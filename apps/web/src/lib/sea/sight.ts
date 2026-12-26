/**
 * One trip in four, on the crossing without a friend to rescue, something rare and harmless: a whale that takes the boat
 * on its back and carries it a while, a ghost ship that answers their light lamp by lamp and fades, or a rain of shooting
 * stars doubled in the water.
 */
import { COURSE, placeOn, type Course } from './course';

export const SIGHTS = ['whale', 'ghost', 'meteors'] as const;
export type SightKind = (typeof SIGHTS)[number];

export interface Sight {
  kind: SightKind | null;
  state: 'none' | 'on' | 'done';
  /** Seconds since it began. */
  time: number;
  x: number;
  /** Seconds the ghost ship has been lit, and the lamps it has lit in answer. */
  answered: number;
  lamps: number;
}

export const SIGHT = {
  whale: { seconds: 6, lift: 1.1, push: 1.8 },
  ghost: { lamps: 5, each: 0.45, seconds: 11, ahead: 12 },
  meteors: { seconds: 7 },
} as const;

export const newSight = (): Sight => ({ kind: null, state: 'none', time: 0, x: 0, answered: 0, lamps: 0 });

/** How high the whale holds them and how hard it carries them on, as it rises and goes down again. */
export function carried(sight: Sight): { lift: number; push: number } {
  if (sight.kind !== 'whale' || sight.state !== 'on') return { lift: 0, push: 0 };
  const swell = Math.sin((Math.PI * Math.min(sight.time, SIGHT.whale.seconds)) / SIGHT.whale.seconds);
  return { lift: SIGHT.whale.lift * swell, push: SIGHT.whale.push * swell };
}

export interface Watching {
  course: Course;
  boatX: number;
  lit: (x: number, y: number, radius: number) => boolean;
  random: () => number;
}

/** One step: returns what has just appeared, if anything. */
export function stepSight(sight: Sight, watching: Watching, seconds: number): SightKind | null {
  const { course, boatX } = watching;
  if (sight.state === 'none') {
    if (course.scene !== 'sight' || course.leg === 0) return null;
    const kind = SIGHTS[Math.floor(watching.random() * SIGHTS.length)]!;
    Object.assign(sight, { kind, state: 'on', time: 0, x: kind === 'ghost' ? placeOn(course.leg, COURSE.there + SIGHT.ghost.ahead) : boatX, answered: 0, lamps: 0 });
    return kind;
  }
  if (sight.state !== 'on') return null;
  sight.time += seconds;
  if (sight.kind === 'whale') sight.x = boatX;
  if (sight.kind === 'ghost' && watching.lit(sight.x, 1.8, 1.6)) {
    sight.answered += seconds;
    sight.lamps = Math.min(SIGHT.ghost.lamps, Math.floor(sight.answered / SIGHT.ghost.each));
  }
  const length = sight.kind === 'whale' ? SIGHT.whale.seconds : sight.kind === 'ghost' ? SIGHT.ghost.seconds : SIGHT.meteors.seconds;
  if (sight.time >= length) sight.state = 'done';
  return null;
}
