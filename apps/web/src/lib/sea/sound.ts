/**
 * What should be heard, as numbers and names: how much there is of each sound of the sea and the shore at this moment,
 * which tune plays, and which short sound answers each thing that happens. The browser makes the sounds from these.
 * Pure: the world is given.
 */
import { BOAT } from './boat';
import { farOn } from './course';
import { piecesOf, workingOf, type Lock } from './locks/lock';
import { clamp, smooth } from './math';
import type { SquidMode } from './threats/squid';
import { breathOf, stirring, type WeatherKind } from './weather';
import { PLACES, type SeaEvent, type SeaEventType, type World } from './world';

export const LAYERS = ['water', 'crickets', 'fire', 'rollers', 'trickle', 'wind', 'creak', 'rain'] as const;
export type LayerName = (typeof LAYERS)[number];

export type Music = 'none' | 'calm' | 'home';

/** Each layer from 0, silent, to 1, all there is of it. How loud that comes out is the engine's affair. */
export interface Soundscape extends Record<LayerName, number> {
  music: Music;
}

export const SILENCE: Readonly<Soundscape> = { water: 0, crickets: 0, fire: 0, rollers: 0, trickle: 0, wind: 0, creak: 0, rain: 0, music: 'none' };

/** Metres out from the home harbour's mouth at which the crickets and the fire are lost, and home comes into sight. */
export const SHORE = { crickets: 24, fire: 14, sight: 16 } as const;
/** Seconds of the morning through which the dance's tune goes on. */
export const DANCE_ON = 12;

/** The squid is about them: no time for a tune. */
const SQUID_ABOUT: readonly SquidMode[] = ['deep', 'arms', 'eye'];

export function musicOf({ phase, since, boat, weather, course }: World): Music {
  if (phase === 'dawn' || (phase === 'morning' && since < DANCE_ON)) return 'home';
  if (phase !== 'out' && phase !== 'back') return 'none';
  // Once home has been seen, drifting back does not lose the tune.
  const seen = phase === 'back' && Math.max(course.far, farOn(-1, boat.x)) >= farOn(-1, PLACES.homeHarbour + SHORE.sight);
  if (seen && !SQUID_ABOUT.includes(weather.squid.mode)) return 'home';
  return stirring(weather) ? 'none' : 'calm';
}

export function soundscape(world: World): Soundscape {
  const { phase, boat, weather, tower } = world;
  // Nothing before the family sets out.
  if (phase === 'moored') return { ...SILENCE };
  const { kind, strength, stage, time, gust } = weather;
  /** How much of that weather shows; it fades away by itself once the crossing is over. */
  const of = (wanted: WeatherKind) => (kind === wanted ? strength : 0);
  const inside = (phase === 'lamp' || phase === 'boarding') && tower.climb >= 0;

  // The water on the hull: with her speed and against a current; little in the air, on the ice or through stone walls.
  const hull = phase === 'washing' ? 1 : phase === 'ashore' ? 0.25 : 0.3 + 0.5 * Math.min(1, Math.abs(boat.vx) / BOAT.speed) + 0.25 * of('high');
  const water = hull * (boat.air > 0.05 ? 0.2 : 1) * (1 - 0.9 * of('ice')) * (inside ? 0.25 : 1);
  // The shore: quiet under weather, and the crickets stop with the day.
  const open = 1 - strength;
  const crickets = (1 - smooth(PLACES.homeHarbour, PLACES.homeHarbour + SHORE.crickets, boat.x)) * open * (phase === 'dawn' ? 0.5 : phase === 'morning' ? 0.2 : 1);
  const fire = (1 - smooth(PLACES.mooring, PLACES.homeHarbour + SHORE.fire, boat.x)) * open;
  // A low tide trickles most while the sea draws back off the rocks.
  const trickle = of('low') * (0.75 - 0.25 * (stage === 'on' ? breathOf(time) : 0));
  const wind = 0.7 * of('ice') + 0.6 * of('hurricane') + (kind === 'hurricane' ? 0.4 * Math.abs(gust) : 0);

  return {
    water: clamp(water, 0, 1),
    crickets,
    fire,
    rollers: of('waves'),
    trickle,
    wind: clamp(wind, 0, 1),
    creak: of('ice'),
    rain: of('hurricane'),
    music: musicOf(world),
  };
}

/** What a short sound is: most go by the name of what happened, and a few more. */
export type Cue =
  | Exclude<SeaEventType, 'turn' | 'open'>
  /** A shutter, a gear, a candle; the piece that opened the lock, whatever it was; a letter typed; a thing solved. */
  | 'wood' | 'brass' | 'candle' | 'last' | 'key' | 'solved';

export interface Heard {
  cue: Cue;
  /** For a candle, how many are alight. */
  n?: number;
}

/** What answers each event. A turn is answered by the lock it was made on. */
const ANSWERS: Record<Exclude<SeaEventType, 'turn'>, Cue> = {
  leap: 'leap',
  splash: 'splash',
  lunge: 'lunge',
  bite: 'bite',
  blow: 'blow',
  miss: 'miss',
  flash: 'flash',
  repel: 'repel',
  struck: 'struck',
  dark: 'dark',
  relit: 'relit',
  open: 'solved',
  lamp: 'lamp',
  won: 'won',
  lost: 'lost',
  star: 'star',
  caught: 'caught',
  sign: 'sign',
  thunder: 'thunder',
  sent: 'sent',
  breach: 'breach',
  perfect: 'perfect',
  rescued: 'rescued',
  bark: 'bark',
  shield: 'shield',
  whale: 'whale',
  ghost: 'ghost',
  meteors: 'meteors',
};

const alight = (lock: Lock): number => Array.from({ length: piecesOf(lock) }, (_, piece) => workingOf(lock, piece)).filter((lit) => lit > 0.5).length;

function turnOn(lock: Lock | null): Heard {
  // The turn that opens a lock leaves none to ask which it was.
  if (lock === null) return { cue: 'last' };
  if (lock.kind === 'candles') return { cue: 'candle', n: alight(lock) };
  return { cue: lock.kind === 'gears' ? 'brass' : 'wood' };
}

/** The short sounds for what one step brought. Call it with the world as that step left it. */
export const soundsFor = (events: readonly SeaEvent[], world: World): Heard[] =>
  events.flatMap(({ type }): Heard[] => {
    if (type === 'turn') return [turnOn(world.tower.lock)];
    return Object.hasOwn(ANSWERS, type) ? [{ cue: ANSWERS[type] }] : [];
  });
