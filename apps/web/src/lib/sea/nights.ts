/**
 * How hard the trip is. Each one won makes the next a level harder, up to the sixth: the sharks, never more than two at
 * once, grow quicker and the light holds them off for less long.
 */
import { arrive, flee, type Pace, type Shark } from './threats/shark';
import { stirring } from './weather';
import { atSea, BLOOD_SECONDS, playable, type World } from './world';

export const NIGHTS_BUILT = 6;
export const NIGHT_KEY = 'login.sea.night';

/** The night kept in the browser, checked: anything else is the first. */
export function readNight(kept: string | null): number {
  const night = Number(kept);
  return Number.isInteger(night) && night >= 1 ? Math.min(night, NIGHTS_BUILT) : 1;
}

/**
 * The sea wakes on the way back: everything comes faster. With blood in the water they are frantic. In the lantern's
 * light the shark is slower. In a weather, which has dangers of its own, the one that hunts takes its time.
 */
const PACE: Record<'out' | 'back' | 'frenzy' | 'storm', Pace> = {
  out: { stalk: [0.45, 0.95], lunge: [0.7, 1.05], circle: 0.6, away: 6 },
  back: { stalk: [0.33, 0.68], lunge: [0.7, 1], circle: 0.42, away: 5.5 },
  frenzy: { stalk: [0.12, 0.35], lunge: [0.7, 0.9], circle: 0.3, away: 4 },
  storm: { stalk: [0.8, 1.6], lunge: [0.7, 1.05], circle: 1, away: 7 },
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
 * Seconds of calm out of harbour before the first fin, and between one arrival and the next; after so long at sea, or
 * with blood in the water, a second joins it. In a weather, which brings dangers of its own, only one hunts; none under
 * the ice.
 */
export const DIRECTOR = { first: 6, between: 2.2, spread: 1.6, everySeconds: 8, most: 2 } as const;

export function stepDirector(world: World, seconds: number, random: () => number): void {
  const { director, boat, sharks, phase } = world;
  if (!playable(phase) || !atSea(boat.x)) {
    Object.assign(director, { atSea: 0, arrival: DIRECTOR.first, extra: 0, keen: false });
    return;
  }
  director.atSea += seconds;
  director.arrival -= seconds;
  const most = stirring(world.weather) ? (world.weather.kind === 'ice' ? 0 : 1) : DIRECTOR.most;
  // Those that came in the calm make way for the weather: the one nearest to biting stays.
  if (most < DIRECTOR.most) {
    const eagerness = ({ mode }: Shark) => (mode === 'bite' || mode === 'lunge' ? 2 : mode === 'stalk' || mode === 'dive' ? 1 : 0);
    const here = sharks.filter((shark) => shark.mode !== 'gone' && shark.mode !== 'flee').sort((a, b) => eagerness(b) - eagerness(a));
    for (const shark of here.slice(most)) flee(shark, boat.x);
  }
  if (director.arrival > 0) return;

  const wanted = Math.min(most, 1 + Math.floor(director.atSea / DIRECTOR.everySeconds) + (phase === 'back' ? 1 : 0) + director.extra);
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
