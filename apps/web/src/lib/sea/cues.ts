/**
 * The first time each danger, friend or puzzle appears, the key or move that answers it is shown on the thing itself,
 * time slows and the rest darkens. Once it has been done, it is never shown again; ignored, it gives up after a while and
 * comes back the next time. Pure: the world and what is asked of it
 * are given; what has been learnt is kept in the world's memory.
 */
import { CUES, type Cue, type CueState } from './cueState';
import { HULL } from './hull';
import { RESCUE } from './rescue';
import { SKI } from './threats/crack';
import { JELLY } from './threats/jelly';
import { REEF } from './threats/reef';
import { hunting } from './threats/shark';
import { armAt, SQUID } from './threats/squid';
import { PANEL, panelY } from './tower';
import { raging } from './weather';
import { atSea, PLACES, playable, type Input, type World } from './world';

interface Spot {
  x: number;
  y: number;
  z?: number;
}

/** How near is near enough to show it: seconds for what is coming, metres for what waits. */
const SOON = { wave: 1.8, crack: 1.6, reef: 5, jelly: 7, spout: 8, friend: 9 } as const;
/** As slow as this and they are waiting. */
const STILL = 0.7;
/** Seconds of the sea's time it stays up unanswered: some eight for the player, as time runs slow meanwhile. */
export const LINGER = 2.5;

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
  if (cue === 'hop' || cue === 'light') {
    const shark = sharks.find((each) => (cue === 'hop' ? each.mode === 'lunge' && each.lunge - each.time < 0.75 : hunting(each.mode) && !each.inLight));
    return shark ? { x: shark.x, y: Math.max(shark.y + sea.tide, sea.tide - 1.1) } : null;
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
  if (cue === 'arm') {
    const arm = weather.squid.arms.find((each) => each.mode === 'rise');
    return arm ? at(armAt(weather.squid, arm), 1.1) : null;
  }
  if (cue === 'eye') return weather.squid.mode === 'eye' ? at(weather.squid.x, SQUID.depth) : null;
  if (cue === 'orca') return weather.orca.mode === 'stalk' || weather.orca.mode === 'warn' ? at(weather.orca.x, -0.3) : null;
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
    case 'hop':
    case 'crack':
      return input.hop;
    case 'wave':
      return input.hop || input.lower;
    case 'light':
    case 'arm':
    case 'eye':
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

/** One step: the cue to show, where it is, and whether it has just been learnt. */
export function stepCue(state: CueState, world: World, input: Input, seconds: number): Cue | null {
  const { learnt } = world.memory;
  let learntNow: Cue | null = null;
  if (state.now !== null && did(state.now, world, input)) {
    if (!learnt.includes(state.now)) learnt.push(state.now);
    learntNow = state.now;
    state.now = null;
  }
  if (state.waited !== null && find(state.waited, world) === null) state.waited = null;
  if (state.now !== null && state.time >= LINGER) Object.assign(state, { waited: state.now, now: null });
  const shown = CUES.find((cue) => !learnt.includes(cue) && cue !== state.waited && find(cue, world) !== null) ?? null;
  // One already up stays while it can, unless a more urgent one comes.
  const still = state.now !== null && find(state.now, world) !== null && (shown === null || CUES.indexOf(shown) >= CUES.indexOf(state.now));
  const next = still ? state.now : shown;
  if (next !== state.now) state.time = 0;
  state.now = next;
  if (next === null) return learntNow;
  state.time += seconds;
  const spot = find(next, world)!;
  Object.assign(state, { x: spot.x, y: spot.y, z: spot.z ?? 0 });
  return learntNow;
}
