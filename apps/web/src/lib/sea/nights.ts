/**
 * How hard the trip is. Each one won makes the next a level harder, up to the sixth: the sharks, never more than two at
 * once, grow quicker and the light holds them off for less long. Which comes when is the course's.
 */
import { COURSE } from './course';
import { arrive, flee, type Pace } from './threats/shark';
import { atSea, BLOOD_SECONDS, playable, type World } from './world';

export const NIGHTS_BUILT = 6;

/**
 * The sea wakes on the way back: everything comes faster. With blood in the water they are frantic. In the lantern's
 * light the shark is slower.
 */
const PACE: Record<'out' | 'back' | 'frenzy', Pace> = {
  out: { stalk: [0.45, 0.95], lunge: [0.7, 1.05], circle: 0.6, away: 6 },
  back: { stalk: [0.33, 0.68], lunge: [0.7, 1], circle: 0.42, away: 5.5 },
  frenzy: { stalk: [0.12, 0.35], lunge: [0.7, 0.9], circle: 0.3, away: 4 },
};
/**
 * No lunge is quicker than this, however hard the trip. A hop made as soon as one is seen clears it, with time to spare
 * for a slow hand.
 */
export const QUICKEST = 0.7;

/** How eager it is on this leg of a trip at level `night`. */
export function paceOf(night: number, kind: keyof typeof PACE): Pace {
  const harder = night - 1;
  const pace = PACE[kind];
  const quicker = ([low, high]: readonly [number, number], by: number, least = 0): readonly [number, number] => [Math.max(least, low * (1 - by * harder)), Math.max(least, high * (1 - by * harder))];
  return { stalk: quicker(pace.stalk, 0.1), lunge: quicker(pace.lunge, 0.035, QUICKEST), circle: pace.circle * (1 - 0.08 * harder), away: pace.away * (1 - 0.12 * harder) };
}

/**
 * Seconds from the sharks' stretch of the course to the first fin, and between one arrival and the next. Further along it
 * a second joins the first; with blood in the water sooner. Past it, into a rescue, a sight or the weather, they leave.
 */
export const DIRECTOR = { first: 0.5, between: 1.2, spread: 1, most: 2 } as const;

export function stepDirector(world: World, seconds: number, random: () => number): void {
  const { director, boat, sharks, phase, course } = world;
  if (!playable(phase) || !atSea(boat.x) || course.scene !== 'sharks') {
    Object.assign(director, { arrival: DIRECTOR.first, extra: 0, keen: false });
    for (const shark of sharks) flee(shark, boat.x);
    return;
  }
  director.arrival -= seconds;
  if (director.arrival > 0) return;

  const wanted = Math.min(DIRECTOR.most, 1 + (course.far >= COURSE.second ? 1 : 0) + director.extra);
  const hunting = sharks.filter((shark) => shark.mode !== 'gone' && shark.mode !== 'flee').length;
  const free = sharks.find((shark) => shark.mode === 'gone');
  if (hunting >= wanted || !free) return;
  if (random() < 0.5) director.side = director.side === 1 ? -1 : 1;
  arrive(free, boat.x, director.side, director.keen);
  director.keen = false;
  director.arrival = DIRECTOR.between + random() * DIRECTOR.spread;
}

/** A bite, or a shark that is hurt: the red cloud calls another, at once. */
export function bleed(world: World, x: number, y: number): void {
  const cloud = world.blood.find((each) => each.age < 0) ?? world.blood.reduce((old, each) => (each.age > old.age ? each : old));
  Object.assign(cloud, { x, y, age: 0 });
  const { director, sharks } = world;
  director.extra = Math.min(2, director.extra + 1);
  director.arrival = Math.min(director.arrival, 0.5);
  director.keen = true;
  // Whoever is circling turns straight back to it.
  for (const shark of sharks) if (shark.mode === 'circle') shark.time = Number.POSITIVE_INFINITY;
}

export function stepBlood(world: World, seconds: number): void {
  for (const cloud of world.blood) {
    if (cloud.age < 0) continue;
    cloud.age += seconds;
    if (cloud.age > BLOOD_SECONDS) cloud.age = -1;
  }
}
