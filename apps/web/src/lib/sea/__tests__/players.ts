/**
 * Simulated players, to hold the night's difficulty: how soon each reacts to a sign, how often it misses one and how
 * steady its timing is. Not a test by itself.
 */
import { LIGHT } from '../light';
import { nextTurn } from '../locks/lock';
import { startNight, stepWorld } from '../step';
import { SHARK, type Shark } from '../threats/shark';
import { newWorld, NO_INPUT, PLACES, STEP, type Input, type SeaEvent, type World } from '../world';

export interface Skill {
  /** Seconds from a sign to doing something about it. */
  reaction: number;
  /** The share of signs never seen. */
  miss: number;
  /** How far its timing of a hop strays, in seconds. */
  jitter: number;
  /** Whether it uses the light on what stalks below. */
  lights: boolean;
}

/**
 * A lunge nobody lights shows only as a glow rushing up: it is noticed later, timed worse and more often missed. A guess
 * at what people can see, not a measurement of it.
 */
export const DARK = { later: 0.1, jitter: 2, miss: 0.15 };

export const RUSHER: Skill = { reaction: 0, miss: 1, jitter: 0, lights: false };
export const AVERAGE: Skill = { reaction: 0.4, miss: 0.25, jitter: 0.16, lights: true };
export const GOOD: Skill = { reaction: 0.25, miss: 0.1, jitter: 0.08, lights: true };
export const PERFECT: Skill = { reaction: 0.02, miss: 0, jitter: 0, lights: true };

export function seeded(seed: number): () => number {
  let state = (seed * 48271 + 911) % 2147483647;
  return () => {
    state = (state * 16807) % 2147483647;
    return state / 2147483647;
  };
}

interface Seen {
  mode: Shark['mode'];
  noticed: boolean;
  since: number;
  /** How long before the bite it means to hop. */
  lead: number;
  /** The same, and whether it saw it at all, if nothing lights it. */
  darkLead: number;
  darkNoticed: boolean;
}

export interface Played {
  won: boolean;
  seconds: number;
  events: SeaEvent[];
}

/** Plays one trip through at a level. `watch` sees every step, for whatever a test wants to hold to. */
export function playNight(skill: Skill, seed: number, watch?: (world: World, input: Input) => void, level = 1): Played {
  const dice = seeded(seed);
  const nerve = seeded(seed + 7717);
  const world = newWorld(level);
  startNight(world);
  const seen: Seen[] = world.sharks.map(() => ({ mode: 'gone', noticed: false, since: 0, lead: 0, darkLead: 0, darkNoticed: false }));
  const events: SeaEvent[] = [];
  let lighting = false;
  let turned = 0;

  while (world.time < 240) {
    const input: Input = { ...NO_INPUT };
    if (world.phase === 'out') input.drive = 1;
    if (world.phase === 'back') input.drive = -1;
    // At a lock every player gets there in the end: a piece turned every half second, always a right one.
    if (world.tower.lock && world.time - turned >= 0.5) {
      input.pick = nextTurn(world.tower.lock);
      turned = world.time;
    }

    let shine = false;
    world.sharks.forEach((shark, index) => {
      const memory = seen[index]!;
      if (shark.mode !== memory.mode) {
        // Diving and stalking are one sign: a shadow under the boat.
        const same = (shark.mode === 'stalk' && memory.mode === 'dive') || (shark.mode === 'dive' && memory.mode === 'approach');
        memory.mode = shark.mode;
        if (!same) {
          memory.noticed = nerve() >= skill.miss;
          memory.since = world.time;
          const stray = (nerve() - 0.5) * skill.jitter * 2;
          memory.lead = 0.45 - stray;
          memory.darkLead = 0.45 - stray * DARK.jitter;
          memory.darkNoticed = skill.miss === 0 || nerve() >= DARK.miss;
        }
      }
      if (!memory.noticed) return;
      // It watches the shark come, slower when lit, and hops as the bite gets near.
      const left = (shark.lunge - shark.time) / (shark.inLight ? SHARK.slowed : 1);
      const reacted = world.time >= memory.since + skill.reaction;
      const spotted = shark.inLight ? reacted : memory.darkNoticed && world.time >= memory.since + skill.reaction + DARK.later;
      const lead = shark.inLight ? memory.lead : memory.darkLead;
      if (shark.mode === 'lunge' && spotted && left <= lead && left > 0.03 && world.boat.hop === 'none') input.hop = true;
      const lurking = shark.mode === 'approach' || shark.mode === 'dive' || shark.mode === 'stalk' || shark.mode === 'lunge';
      if (skill.lights && lurking && reacted) shine = true;
    });
    // It saves a little: the last of the lantern is no use to anyone.
    if (shine && world.phase !== 'lamp' && world.lantern.dark === 0 && world.lantern.charge > (lighting ? 0.05 : LIGHT.repel + 0.1)) {
      input.light = true;
      input.press = !lighting;
    }
    lighting = input.light;

    watch?.(world, input);
    events.push(...stepWorld(world, input, dice, STEP));
    if (world.phase === 'dawn') return { won: true, seconds: world.time, events };
    if (world.phase === 'washing') return { won: false, seconds: world.time, events };
    if (world.phase === 'out' && world.boat.x < PLACES.mooring - 1) break;
  }
  return { won: false, seconds: world.time, events };
}

export function winRate(skill: Skill, rounds: number, level = 1): { rate: number; seconds: number } {
  let won = 0;
  let seconds = 0;
  for (let seed = 1; seed <= rounds; seed += 1) {
    const night = playNight(skill, seed, undefined, level);
    if (night.won) {
      won += 1;
      seconds += night.seconds;
    }
  }
  return { rate: won / rounds, seconds: won ? seconds / won : 0 };
}
