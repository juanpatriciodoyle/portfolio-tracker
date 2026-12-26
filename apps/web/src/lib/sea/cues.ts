/**
 * The first time each danger, friend or puzzle appears, time slows, the rest darkens and the keys or moves that answer it
 * are shown on the thing itself, for two seconds at the most. Done or not, it is never shown again. Pure: the world and
 * what is asked of it are given; what has been shown is kept in the world's memory.
 */
import { CUES, type Cue, type CueState } from './cueState';
import { HULL } from './hull';
import { RESCUE } from './rescue';
import { SKI } from './threats/crack';
import { JELLY } from './threats/jelly';
import { REEF } from './threats/reef';
import { hunting, SHARK } from './threats/shark';
import { armAt, SQUID } from './threats/squid';
import { PANEL, panelY } from './tower';
import { raging } from './weather';
import { atSea, PLACES, playable, type Input, type World } from './world';

interface Spot {
  x: number;
  y: number;
  z?: number;
}

/**
 * How near is near enough to show it: seconds for what is coming, metres for what waits. A moment is short, so one that
 * lurks waits until it can be made out: `lurker` for the shark and the orca, which turn up further off and unseen.
 */
const SOON = { wave: 1.8, crack: 1.6, reef: 5, jelly: 7, spout: 8, friend: 9, lurker: 6 } as const;
/** Seconds an arm has been rising before there is enough of it above the water to point at. */
const RISEN = 0.8;
/** As slow as this and they are waiting. */
const STILL = 0.7;
/** A teaching moment: how slow the sea runs through it, and the most real seconds that lasts. */
export const TEACH = { pace: 0.3, seconds: 2 } as const;
/** The same in seconds of the sea's own time, which is what the rules count. */
export const LINGER = TEACH.seconds * TEACH.pace;
/** Seconds of the sea's time between one moment and the next, so that two never run into one long one. */
export const REST = 1;

/** Where the thing that `cue` answers is, if this is the moment for it. */
function find(cue: Cue, world: World): Spot | null {
  const { boat, weather, sharks, sea, tower, rescue, phase } = world;
  const way = weather.leg || world.course.leg || 1;
  /** Metres ahead of the middle of the boat. */
  const ahead = (x: number) => (x - boat.x) * way;
  const inSea = playable(phase) && atSea(boat.x);
  const at = (x: number, y: number): Spot => ({ x, y: y + sea.tide });
  if (cue === 'shutters' || cue === 'gears' || cue === 'candles') {
    return phase === 'lamp' && tower.lock?.kind === cue ? { x: PLACES.lighthouse, y: panelY(tower.open), z: PANEL.z } : null;
  }
  if (!inSea) return null;
  if (cue === 'shark') {
    const shark = sharks.find((each) => hunting(each.mode) && Math.abs(each.x - boat.x) < SOON.lurker);
    // Its place is its head, under the water: the ring goes back to the fin.
    return shark ? { x: shark.x + shark.side * SHARK.fin, y: Math.max(shark.y + sea.tide, sea.tide - 1.1), z: SHARK.lane } : null;
  }
  if (cue === 'dog' || cue === 'turtle' || cue === 'fisher') {
    return rescue.who === cue && rescue.state === 'adrift' && Math.abs(ahead(rescue.x)) < SOON.friend ? { ...at(rescue.x, 0.3), z: RESCUE.depth[cue] } : null;
  }
  if (!raging(weather)) return null;
  const speed = Math.max(0.5, Math.abs(boat.vx));
  if (cue === 'wave') {
    const wave = weather.waves.find((each) => each.on && each.breaking && !each.spent && Math.abs(each.x - boat.x) / (speed + 2.1) < SOON.wave);
    return wave ? at(wave.x, wave.height) : null;
  }
  if (cue === 'crack') {
    const skier = boat.x + boat.facing * SKI.ahead;
    const crack = weather.cracks.find((each) => each.on && !each.spent && (each.x - skier) * boat.facing > 0 && Math.abs(each.x - skier) / speed < SOON.crack);
    return crack ? at(crack.x, 0.1) : null;
  }
  if (cue === 'squid') {
    const arm = weather.squid.arms.find((each) => each.mode === 'rise' && each.time > RISEN);
    if (arm) return at(armAt(weather.squid, arm), 1.1);
    return weather.squid.mode === 'eye' ? at(weather.squid.x, SQUID.depth) : null;
  }
  if (cue === 'orca') {
    const { mode, x } = weather.orca;
    return (mode === 'stalk' || mode === 'warn') && Math.abs(x - boat.x) < SOON.lurker ? at(x, -0.3) : null;
  }
  if (cue === 'jelly') {
    const jelly = weather.jellies.find((each) => each.on && !each.spent && each.y > JELLY.stings && ahead(each.x) > HULL.half && ahead(each.x) < SOON.jelly);
    return jelly ? at(jelly.x, -0.3) : null;
  }
  if (cue === 'rock') {
    const reef = weather.reefs.find((each) => each.on && !each.spent && sea.tide < REEF.shows && ahead(each.x) > REEF.reach && ahead(each.x) < REEF.reach + SOON.reef);
    return reef ? { x: reef.x, y: Math.max(sea.tide, REEF.tip) } : null;
  }
  const spout = weather.spout;
  return spout.on && !spout.spent && ahead(spout.x) > 0 && ahead(spout.x) < SOON.spout ? at(spout.x, 1.5) : null;
}

/** Whether what was asked on this step answers it. */
function did(cue: Cue, world: World, input: Input): boolean {
  const { boat, weather, rescue } = world;
  const waiting = Math.abs(boat.vx) < STILL;
  switch (cue) {
    case 'shark':
      return input.hop || input.light;
    case 'crack':
      return input.hop;
    case 'wave':
      return input.hop || input.lower;
    case 'squid':
      return input.light;
    case 'orca':
      return input.light || Math.abs(boat.vx) > 2.5;
    case 'jelly':
      return input.light || waiting;
    case 'rock':
      return waiting;
    case 'spout':
      return waiting && !weather.spout.spent;
    case 'dog':
    case 'turtle':
    case 'fisher':
      return rescue.progress > 0.2;
    default:
      return input.choose !== 0 || input.twist !== 0 || input.pick !== null || input.drag !== null;
  }
}

/** One step: starts the next moment when one is due, and ends the one showing once it is answered or its time is up. */
export function stepCue(state: CueState, world: World, input: Input, seconds: number): void {
  const { learnt } = world.memory;
  if (state.now === null) {
    state.rest = Math.max(0, state.rest - seconds);
    if (state.rest > 0) return;
    // Nothing is taught to one who is already doing it: that moment is kept for when it can be of use.
    const next = CUES.find((cue) => !learnt.includes(cue) && find(cue, world) !== null && !did(cue, world, input));
    if (next === undefined) return;
    // Shown is enough: it is not shown again, done or not.
    learnt.push(next);
    state.now = next;
    state.time = 0;
  }
  state.time += seconds;
  if (did(state.now, world, input) || state.time >= LINGER) {
    Object.assign(state, { now: null, rest: REST });
    return;
  }
  // Followed while it can be found. Out of reach or gone by, the ring stays where it last was: the moment has its time.
  const spot = find(state.now, world);
  if (spot) Object.assign(state, { x: spot.x, y: spot.y, z: spot.z ?? 0 });
}
