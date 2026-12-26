/**
 * Simulated players, to hold the night's difficulty: how soon each reacts to a sign, how often it misses one and how
 * steady its timing is. Not a test by itself.
 */
import { LIGHT } from '../light';
import { nextTurn } from '../locks/lock';
import { startNight, stepWorld } from '../step';
import { SHARK, type Shark } from '../threats/shark';
import { REEF } from '../threats/reef';
import { SPOUT } from '../threats/spout';
import { coveredFor, dangers, pushOf, type WeatherKind } from '../weather';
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

/** How far short of a column of jellyfish a player waits. */
const JELLY_SHORT = 3.4;

/**
 * True on GitHub's machines. The biggest tests that play night after night are skipped there, where they take far longer
 * than they are worth, and run here: `it.skipIf(ON_CI)`.
 */
export const ON_CI = Boolean(import.meta.env.CI);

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

/** What it makes of one of the sea's dangers, as of the sharks'. */
interface Noted {
  noticed: boolean;
  since: number;
  lead: number;
  darkLead: number;
  darkNoticed: boolean;
  /** Under a lifted spout, or over a covered reef, committed. */
  going?: boolean;
}

/** Holds the boat `short` metres back from a place `gap` ahead on a crossing going `way`. */
const holdAt = (gap: number, short: number, way: 1 | -1): -1 | 0 | 1 => (gap < short - 0.3 ? (-way as -1 | 1) : gap > short + 0.6 ? way : 0);

/** What it does about the weather on this step: hop, shine, or hold back and wait. */
function weather(world: World, skill: Skill, noted: Map<string, Noted>, nerve: () => number, input: Input): boolean {
  const { boat, lantern } = world;
  let shine = false;
  const list = dangers(world.weather, boat, boat.vx + pushOf(world.weather, boat.lowered));
  for (const id of noted.keys()) if (!list.some((danger) => danger.id === id)) noted.delete(id);
  for (const danger of list) {
    let memory = noted.get(danger.id);
    if (!memory) {
      memory = note(world, skill, nerve);
      noted.set(danger.id, memory);
    }
    if (!memory.noticed) continue;
    const reacted = world.time >= memory.since + skill.reaction;
    // What lies dark in the water, it lights to see.
    if (skill.lights && reacted && danger.dim && !danger.lit && danger.eta < 3) shine = true;
    const seen = danger.lit || !danger.dim;
    const spotted = seen ? reacted : memory.darkNoticed && world.time >= memory.since + skill.reaction + DARK.later;
    const way = (world.weather.leg || 1) as 1 | -1;
    if (danger.wait && danger.id === 'spout') {
      const { spout } = world.weather;
      const gap = (spout.x - boat.x) * way;
      if (!spotted || gap > 7 || gap < -SPOUT.reach) continue;
      // Through while it is off the water, with time enough to get by; else wait short of it, backing off if it nears.
      const left = SPOUT.down + SPOUT.up - (spout.time % (SPOUT.down + SPOUT.up));
      // With the wind against them, and a moment to gather way. Once going under it, on they go.
      if (spout.lift > 0.5 && (memory.going || left > (gap + SPOUT.reach) / 2.2 + 0.35)) {
        memory.going = true;
        continue;
      }
      memory.going = false;
      input.drive = holdAt(gap, SPOUT.reach + 1.4, way);
      continue;
    }
    if (danger.id.startsWith('reef')) {
      const reef = world.weather.reefs[Number(danger.id.slice(4))]!;
      const gap = (reef.x - boat.x) * way;
      if (!spotted || gap > 8 || gap < -REEF.reach || memory.going) continue;
      // Over it only while the swell covers it for as long as that takes, with a moment to gather way.
      if (coveredFor(world.weather) > (gap + REEF.reach) / 3 + 0.35) {
        memory.going = true;
        continue;
      }
      input.drive = holdAt(gap, REEF.reach + 0.8, way);
      continue;
    }
    if (danger.id.startsWith('jelly')) {
      const jelly = world.weather.jellies[Number(danger.id.slice(5))]!;
      const gap = (jelly.x - boat.x) * way;
      // Without the light to send it down, or with the lantern out, it is waited out.
      if (spotted && (!skill.lights || lantern.dark > 0 || lantern.charge < 0.5) && gap < 8 && gap > 0 && (jelly.mode === 'rise' || jelly.mode === 'up')) {
        input.drive = holdAt(gap, JELLY_SHORT, way);
      }
    }
    if (danger.hop && spotted && danger.eta <= (seen ? memory.lead : memory.darkLead) && danger.eta > 0.03 && boat.hop === 'none') input.hop = true;
    if (danger.light && skill.lights && reacted) shine = true;
  }
  return shine;
}

function note(world: World, skill: Skill, nerve: () => number): Noted {
  const noticed = nerve() >= skill.miss;
  const stray = (nerve() - 0.5) * skill.jitter * 2;
  return { noticed, since: world.time, lead: 0.45 - stray, darkLead: 0.45 - stray * DARK.jitter, darkNoticed: skill.miss === 0 || nerve() >= DARK.miss };
}

export interface Played {
  won: boolean;
  seconds: number;
  events: SeaEvent[];
}

/**
 * Plays one trip through at a level. `watch` sees every step, for whatever a test wants to hold to; `weathers` sets the
 * weather out and home.
 */
export function playNight(skill: Skill, seed: number, watch?: (world: World, input: Input) => void, level = 1, weathers?: readonly WeatherKind[]): Played {
  const dice = seeded(seed);
  const nerve = seeded(seed + 7717);
  const world = newWorld(level, weathers);
  const noted = new Map<string, Noted>();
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

    let shine = weather(world, skill, noted, nerve, input);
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

export function winRate(skill: Skill, rounds: number, level = 1, weathers?: readonly WeatherKind[]): { rate: number; seconds: number } {
  let won = 0;
  let seconds = 0;
  for (let seed = 1; seed <= rounds; seed += 1) {
    const night = playNight(skill, seed, undefined, level, weathers);
    if (night.won) {
      won += 1;
      seconds += night.seconds;
    }
  }
  return { rate: won / rounds, seconds: won ? seconds / won : 0 };
}
