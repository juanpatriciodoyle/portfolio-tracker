/**
 * Everything the rules of the sea game know. Pure: no DOM, and no clock or dice of its own, so that whole nights can be
 * played in a test. Places are metres along the sea, from the shore at home towards the island.
 */
import { newBoat, type Boat, type Helm } from './boat';
import { newLantern, type Lantern, type Point } from './light';
import type { Lock, Turn } from './locks/lock';
import { newStar, type Star } from './star';
import { newShark, type Shark } from './threats/shark';
import { waveHeight } from './water';

/** The rules step this often: 120 times a second. */
export const STEP = 1 / 120;

/** The bites the father can take on one trip: the last of them ends it. */
export const LIVES = 3;

export const PLACES = {
  line: -11.6,
  chopping: -9.4,
  house: -6.6,
  fire: -2.9,
  beach: 1.5,
  jettyEnd: 3.1,
  mooring: 5.6,
  /** Where the wave leaves the boat on a lost night, in the shallows off the jetty. */
  aground: 5.4,
  /** Up to here the sea is safe: the home shore. */
  homeHarbour: 10,
  /** From here on it is safe again: the island. */
  islandHarbour: 100,
  dock: 106.6,
  pier: 109.1,
  crank: 110.8,
  lighthouse: 113.2,
} as const;

/** Heights of the wooden decks and of the rock the lighthouse stands on, above still water. */
export const DECK = 0.48;
export const ROCK = 1.25;
export const BEACH = 0.42;

/** Where feet stand at `x`: the home shore and its jetty, or the island and its pier. */
export function groundAt(x: number): number {
  if (x < PLACES.beach) return x > -1.5 ? 0.12 + (BEACH - 0.12) * Math.min(1, (PLACES.beach - x) / 3) : BEACH;
  if (x <= PLACES.jettyEnd + 0.2) return DECK;
  if (x < PLACES.pier) return DECK;
  return x < PLACES.crank - 0.6 ? DECK + (ROCK - DECK) * Math.max(0, (x - PLACES.pier) / (PLACES.crank - 0.6 - PLACES.pier)) : ROCK;
}

export const atSea = (x: number): boolean => x > PLACES.homeHarbour && x < PLACES.islandHarbour;

export type Phase = 'moored' | 'out' | 'lamp' | 'boarding' | 'back' | 'dawn' | 'morning' | 'washing' | 'ashore';

/** A red cloud in the water. `age` is below 0 while the place for it is free. */
export interface Blood {
  x: number;
  y: number;
  age: number;
}

export const BLOOD_SECONDS = 9;

export interface World {
  /** How hard the trips have become: one more with every one won. */
  night: number;
  phase: Phase;
  /** Seconds since the phase began. */
  since: number;
  /** Seconds of the sea: the swells run on this. */
  time: number;
  boat: Boat;
  lantern: Lantern;
  sharks: Shark[];
  director: {
    /** Seconds out of harbour on this leg: the longer, the more come. */
    atSea: number;
    /** Seconds until another may arrive. */
    arrival: number;
    /** More that blood has called. */
    extra: number;
    keen: boolean;
    side: 1 | -1;
    /** When the last bite landed, missed or was thrown back. */
    struck: number;
  };
  blood: Blood[];
  star: Star;
  tower: Tower;
  lighthouse: {
    lit: boolean;
    clock: number;
    /** Seconds from one sweep to the next: fewer for a climb made without help. */
    period: number;
    /** Where the sweeping beam falls on the water, while it sweeps. */
    beam: number | null;
  };
  /** The father's: the only one the sea ever marks. */
  wound: { bites: number; since: number };
  /** The wave that carries a lost trip home. */
  bore: { x: number; height: number };
  /** Seconds into the fade between a night and the next, or null. */
  veil: number | null;
}

/** The way up the lighthouse: the stair, and what bars it. */
export interface Tower {
  /** Three locks, or the day's word. Null until they are at the door. */
  bar: 'locks' | 'word' | null;
  /** The floor the way is open to: 0 at the foot of the stair, 3 at the lamp. */
  open: number;
  /** Where he is, in floors: -1 outside the door, 0 at the foot of the stair, 3 at the lamp. */
  climb: number;
  /** The lock before him, once he stands at it. */
  lock: Lock | null;
  /** The piece the arrows are on. */
  chosen: number;
  /** Seconds since the lock last came nearer to opening, how near it has come, and the piece that glimmers. */
  stuck: number;
  best: number;
  glimmer: number | null;
  /** Hints given. */
  helps: number;
}

export const newTower = (): Tower => ({ bar: null, open: 0, climb: -1, lock: null, chosen: 0, stuck: 0, best: 0, glimmer: null, helps: 0 });

/** What the person asks for on one step. */
export interface Input extends Helm {
  /** The light button is down. */
  light: boolean;
  /** It went down on this step. */
  press: boolean;
  /** Where the mouse points, in metres; null aims by itself. */
  aim: Point | null;
  /** Before a lock: on to the next or the last piece, or turn the chosen one. Each for one step only. */
  choose: -1 | 0 | 1;
  twist: -1 | 0 | 1;
  /** A piece clicked: chosen and turned at once. */
  pick: Turn | null;
  /** Whether there is a word for today. */
  word: 'none' | 'coming' | 'ready';
  /** He has it: the helps it took. */
  solved: { helps: number } | null;
}

export const NO_INPUT: Input = { drive: 0, target: null, hop: false, lower: false, light: false, press: false, aim: null, choose: 0, twist: 0, pick: null, word: 'none', solved: null };

export type SeaEventType = 'leap' | 'splash' | 'lunge' | 'bite' | 'miss' | 'flash' | 'repel' | 'struck' | 'dark' | 'relit' | 'turn' | 'open' | 'lamp' | 'won' | 'lost' | 'star' | 'caught';

export interface SeaEvent {
  type: SeaEventType;
  x: number;
  y: number;
}

export const newWorld = (night: number): World => ({
  night,
  phase: 'moored',
  since: 0,
  time: 0,
  boat: newBoat(PLACES.mooring),
  lantern: newLantern(),
  sharks: [newShark(), newShark()],
  director: { atSea: 0, arrival: 1, extra: 0, keen: false, side: 1, struck: Number.NEGATIVE_INFINITY },
  blood: Array.from({ length: 6 }, () => ({ x: 0, y: 0, age: -1 })),
  star: newStar(),
  tower: newTower(),
  lighthouse: { lit: false, clock: 0, period: 9, beam: null },
  wound: { bites: 0, since: 0 },
  bore: { x: 0, height: 0 },
  veil: null,
});

/** Where the lantern hangs, on the mast of the boat. */
export function lanternAt(world: World): Point {
  const { boat, time, bore } = world;
  return { x: boat.x + boat.facing * 0.45, y: waveHeight(boat.x, 0, time, bore) + boat.air + 2.25 };
}

export function goTo(world: World, phase: Phase): void {
  world.phase = phase;
  world.since = 0;
}

export const playable = (phase: Phase): boolean => phase === 'out' || phase === 'back';
