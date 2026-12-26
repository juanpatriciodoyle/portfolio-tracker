/**
 * The weather: one on every crossing, a different one out and home, all five before any comes round again. It waits for
 * the course to reach its sign, shows it, and then rages until a shore is near: the harbours are always safe. Pure: the
 * boat, the dice and the time are given.
 */
import { lerp, smooth, towards } from './math';
import { newCracks, split, CRACK, SKI, stepCracks, type Crack } from './threats/crack';
import { newJellies, stepJellies, swarm, JELLY, type Jelly } from './threats/jelly';
import { leave, newOrca, stepOrca, type Orca } from './threats/orca';
import { interval, retire, type Passing } from './threats/passing';
import { layReefs, newReefs, REEF, stepReefs, type Reef } from './threats/reef';
import { newSpout, SPOUT, stepSpout, twist, type Spout } from './threats/spout';
import { armAt, banish, newSquid, SQUID, stepSquid, type Squid } from './threats/squid';
import { newWaves, raise, stepWaves, WAVE, type Wave } from './threats/wave';

export type WeatherKind = 'waves' | 'low' | 'high' | 'ice' | 'hurricane';
export const WEATHERS: readonly WeatherKind[] = ['waves', 'low', 'high', 'ice', 'hurricane'];
export type WeatherStage = 'calm' | 'sign' | 'on';

/** Seconds of the sign before it comes. */
export const SIGN_SECONDS = 2;
/** How much of it a sign shows, and how fast it comes on and dies away. */
const SIGN_STRENGTH = 0.35;
const EASE = 0.7;

const TIDE: Record<WeatherKind, number> = { waves: 0, low: -0.8, high: 0.55, ice: 0, hurricane: 0 };
/** Low tide: the sea breathes this far above and below its low, once in `period` seconds, with a short turn between. */
export const BREATH = { period: 7, swing: 0.4, soft: 0.3 } as const;
const SWELL: Record<WeatherKind, number> = { waves: 1.5, low: 0.6, high: 1.2, ice: 0, hurricane: 1.9 };
/** The current of a high tide, always against them, and the push of a gust with the sail up and down. In m/s. */
export const CURRENT = 0.8;
export const GUST = { seconds: 3.4, sail: 1.6, lowered: 0.45 } as const;
export const LIGHTNING = { first: 1.5, every: 4.5, spread: 3.5 } as const;
/** Nothing new rises this close to a harbour. */
const OFFSHORE = 3;

export interface Weather {
  /** The crossing's, or the last one's once it is over. */
  kind: WeatherKind | null;
  /** The crossing under way: out (1), home (-1) or none. */
  leg: 1 | -1 | 0;
  stage: WeatherStage;
  /** Seconds in this stage; while calm, seconds at sea. */
  time: number;
  /** How much of it there is, 0 to 1. */
  strength: number;
  /** Those still to come before any repeats, and the last drawn. */
  bag: WeatherKind[];
  last: WeatherKind | null;
  /** Seconds until its next danger, and how many it has sent. */
  next: number;
  waves: Wave[];
  reefs: Reef[];
  jellies: Jelly[];
  cracks: Crack[];
  orca: Orca;
  spout: Spout;
  squid: Squid;
  gust: number;
  /** Seconds since lightning struck, where it struck, and seconds until the next. */
  flash: number;
  bolt: number;
  thunder: number;
}

export const newWeather = (bag: readonly WeatherKind[] = [], last: WeatherKind | null = null): Weather => ({
  kind: null,
  leg: 0,
  stage: 'calm',
  time: 0,
  strength: 0,
  bag: [...bag],
  last,
  next: 0,
  waves: newWaves(),
  reefs: newReefs(),
  jellies: newJellies(),
  cracks: newCracks(),
  orca: newOrca(),
  spout: newSpout(),
  squid: newSquid(),
  gust: 0,
  flash: 9,
  bolt: 0,
  thunder: LIGHTNING.first,
});

/** The next out of the bag; a new one, shuffled, never starts with the one just gone. */
export function drawWeather(weather: Weather, random: () => number): WeatherKind {
  if (weather.bag.length === 0) {
    const bag = [...WEATHERS];
    for (let i = bag.length - 1; i > 0; i -= 1) {
      const j = Math.floor(random() * (i + 1));
      [bag[i], bag[j]] = [bag[j]!, bag[i]!];
    }
    if (bag[0] === weather.last) bag.push(bag.shift()!);
    weather.bag = bag;
  }
  weather.last = weather.bag.shift()!;
  return weather.last;
}

/** -1 while the sea draws back off the rocks of a low tide, 1 while the swell covers them. It begins drawn back. */
export const breathOf = (seconds: number): number => smooth(-BREATH.soft, BREATH.soft, -Math.cos((2 * Math.PI * seconds) / BREATH.period)) * 2 - 1;
export const tideOf = ({ kind, strength, stage, time }: Weather): number => (kind ? (TIDE[kind] + (kind === 'low' && stage === 'on' ? BREATH.swing * breathOf(time) : 0)) * strength : 0);
/** Seconds the swell, at its full, will still cover the rocks; 0 while they show. */
export function coveredFor(weather: Weather): number {
  let ahead = 0;
  while (ahead < BREATH.period && tideOf({ ...weather, strength: 1, time: weather.time + ahead }) >= REEF.shows) ahead += 0.05;
  return ahead;
}
export const swellOf = ({ kind, strength }: Weather): number => (kind ? lerp(1, SWELL[kind], strength) : 1);
/** How frozen the sea is, 0 to 1. */
export const iceOf = ({ kind, strength }: Weather): number => (kind === 'ice' ? strength : 0);

/** What the current or the wind does to the boat, in m/s towards the island. */
export function pushOf({ kind, strength, leg, gust }: Weather, lowered: boolean): number {
  if (kind === 'high') return -leg * CURRENT * strength;
  return kind === 'hurricane' ? gust * (lowered ? GUST.lowered : GUST.sail) : 0;
}

/** Whether it is raging: past its sign. */
export const raging = (weather: Weather): boolean => weather.leg !== 0 && weather.stage === 'on';
/** Whether it has begun to show. */
export const stirring = (weather: Weather): boolean => weather.leg !== 0 && weather.stage !== 'calm';

function clear(weather: Weather): void {
  for (const slot of [...weather.reefs, ...weather.jellies, ...weather.cracks, weather.spout]) retire(slot);
  for (const wave of weather.waves) wave.on = false;
  banish(weather.squid);
}

function begin(weather: Weather, passing: Passing): void {
  const { x, way, random } = passing;
  weather.next = 0.6;
  if (weather.kind === 'low') layReefs(weather.reefs, x, way, random);
  if (weather.kind === 'ice') Object.assign(weather.orca, newOrca());
  if (weather.kind === 'hurricane') {
    weather.next = SPOUT.first;
    weather.thunder = LIGHTNING.first;
    Object.assign(weather.squid, newSquid());
  }
}

/** Where the next danger may rise, if that is still out at sea. */
function ahead(passing: Passing, far: number, from: number, to: number): number | null {
  const x = passing.x + passing.way * far;
  return x > from + OFFSHORE && x < to - OFFSHORE ? x : null;
}

function dangersAt(weather: Weather, passing: Passing, sea: Waters): void {
  const { seconds } = passing;
  weather.next -= seconds;
  const due = (far: number) => (weather.next <= 0 ? ahead(passing, far, sea.from, sea.to) : null);
  if (weather.kind === 'waves') {
    const x = due(WAVE.ahead);
    if (x !== null) {
      raise(weather.waves, x, passing.way, passing.random);
      weather.next = interval(WAVE.every, WAVE.spread, passing);
    }
  } else if (weather.kind === 'low') {
    stepReefs(weather.reefs, passing);
  } else if (weather.kind === 'high') {
    const x = due(JELLY.ahead);
    if (x !== null) {
      swarm(weather.jellies, x);
      weather.next = interval(JELLY.every, JELLY.spread, passing);
    }
    stepJellies(weather.jellies, passing);
  } else if (weather.kind === 'ice') {
    const x = due(CRACK.ahead);
    if (x !== null) {
      split(weather.cracks, x);
      weather.next = interval(CRACK.every, CRACK.spread, passing);
    }
    stepCracks(weather.cracks, passing);
    stepOrca(weather.orca, passing);
  } else if (weather.kind === 'hurricane') {
    if (passing.way === 1) {
      const x = due(SPOUT.ahead);
      if (x !== null) {
        twist(weather.spout, x, passing.random);
        weather.next = interval(SPOUT.every, SPOUT.spread, passing);
      }
      stepSpout(weather.spout, passing);
    }
  }
}

/** The sea the crossing is made on: where it is between the harbours. */
export interface Waters {
  atSea: boolean;
  /** The crossing has come as far as the sign. */
  signal: boolean;
  /** Seconds on the sea's clock: the gusts run on it. */
  time: number;
  /** The harbours' mouths, and how near one the weather has died down, 0 to 1. */
  from: number;
  to: number;
  shelter: number;
}

export function stepWeather(weather: Weather, leg: 1 | -1 | 0, passing: Passing, sea: Waters): 'sign' | 'thunder' | null {
  const { seconds } = passing;
  let news: 'sign' | 'thunder' | null = null;
  if (leg !== weather.leg) {
    if (leg !== 0) {
      clear(weather);
      weather.kind = drawWeather(weather, passing.random);
      weather.stage = 'calm';
      weather.time = 0;
    }
    weather.leg = leg;
  }
  if (leg !== 0 && sea.atSea) weather.time += seconds;
  if (leg !== 0 && weather.stage === 'calm' && sea.signal) {
    Object.assign(weather, { stage: 'sign', time: 0 });
    news = 'sign';
  } else if (leg !== 0 && weather.stage === 'sign' && weather.time >= SIGN_SECONDS) {
    Object.assign(weather, { stage: 'on', time: 0 });
    begin(weather, passing);
  }
  const wanted = leg === 0 ? 0 : weather.stage === 'on' ? 1 : weather.stage === 'sign' ? SIGN_STRENGTH : 0;
  weather.strength = towards(weather.strength, wanted * sea.shelter, EASE * seconds);

  const on = raging(weather) && sea.atSea;
  if (on) dangersAt(weather, passing, sea);
  else {
    clear(weather);
    // Still fading: what is out of use waits to be used again.
    stepReefs(weather.reefs, passing);
    stepJellies(weather.jellies, passing);
    stepCracks(weather.cracks, passing);
    stepSpout(weather.spout, passing);
  }
  stepWaves(weather.waves, passing, weather.strength);
  if (!on || weather.kind !== 'ice') leave(weather.orca, seconds);
  // The squid comes only on the way home, and lingers a moment as it goes.
  if (weather.kind === 'hurricane' && passing.way === -1 && (on || weather.squid.mode === 'leave')) stepSquid(weather.squid, passing);

  const storm = weather.kind === 'hurricane' ? weather.strength : 0;
  weather.gust = Math.sin((2 * Math.PI * sea.time) / GUST.seconds) * storm;
  weather.flash += seconds;
  if (on && weather.kind === 'hurricane') {
    weather.thunder -= seconds;
    if (weather.thunder <= 0) {
      weather.flash = 0;
      weather.bolt = passing.x + passing.way * (passing.random() * 18 - 4);
      weather.thunder = LIGHTNING.every + passing.random() * LIGHTNING.spread;
      news = 'thunder';
    }
  }
  return news;
}

/** Something that can still hurt them: when it would, and what answers it. */
export interface Danger {
  id: string;
  x: number;
  y: number;
  /** Seconds until it reaches them as they go. */
  eta: number;
  hop: boolean;
  light: boolean;
  /** To be let pass: it cannot be hopped. */
  wait: boolean;
  lit: boolean;
  /** Low in the dark water: hard to make out unless a light falls on it. */
  dim: boolean;
}

/** How far ahead of the boat he is on the ice, skiing. */
export const leadOf = (weather: Weather, boat: { facing: 1 | -1 }): number => (iceOf(weather) > 0.5 ? boat.facing * SKI.ahead : 0);

/** What is coming at a boat that moves at `going` m/s towards the island. */
export function dangers(weather: Weather, boat: { x: number; facing: 1 | -1 }, going: number): Danger[] {
  if (!raging(weather)) return [];
  const list: Danger[] = [];
  /** Seconds until something moving at `speed` meets whoever is at `at`; endless if they are not closing. */
  const eta = (x: number, speed = 0, at = boat.x) => {
    const closing = (going - speed) * Math.sign(x - at);
    return closing > 0.3 ? Math.abs(x - at) / closing : Number.POSITIVE_INFINITY;
  };
  const add = (id: string, x: number, y: number, when: number, answers: Partial<Danger>, lit: boolean) =>
    list.push({ id, x, y, eta: when, hop: false, light: false, wait: false, dim: false, lit, ...answers });

  if (weather.kind === 'waves') {
    weather.waves.forEach((wave, i) => {
      if (wave.on && !wave.spent && wave.breaking) add(`wave${i}`, wave.x, wave.height, eta(wave.x, wave.face * WAVE.speed), { hop: true, dim: true }, wave.lit);
    });
  }
  weather.reefs.forEach((reef, i) => reef.on && !reef.spent && add(`reef${i}`, reef.x, REEF.tip, eta(reef.x), { wait: true, dim: true }, reef.lit));
  // Unless light has sent it down, a column may be up by the time they reach it.
  weather.jellies.forEach((jelly, i) => jelly.on && !jelly.spent && jelly.time >= 0 && add(`jelly${i}`, jelly.x, Math.min(jelly.y, -0.3), eta(jelly.x), { light: true, wait: true }, jelly.lit));
  // On the ice it is the skier, ahead of the boat, who meets the cracks.
  const skier = boat.x + leadOf(weather, boat);
  weather.cracks.forEach((crack, i) => crack.on && !crack.spent && add(`crack${i}`, crack.x, 0, eta(crack.x, 0, skier), { hop: true, dim: true }, crack.lit));
  const { orca, spout, squid } = weather;
  if (orca.mode === 'stalk' || orca.mode === 'warn') add('orca', orca.x, -0.3, eta(orca.x), { light: true }, orca.lit);
  if (spout.on && !spout.spent) add('spout', spout.x, 0.4, eta(spout.x, -weather.leg * SPOUT.speed), { wait: true, dim: true }, spout.lit);
  squid.arms.forEach((arm, i) => {
    if (arm.mode === 'rise') add(`arm${i}`, armAt(squid, arm), 1.1, SQUID.rise - arm.time + SQUID.slap * 0.6, { light: true }, arm.lit);
  });
  if (squid.mode === 'eye') add('eye', squid.x, SQUID.depth, 1, { light: true }, squid.lit);
  return list;
}
