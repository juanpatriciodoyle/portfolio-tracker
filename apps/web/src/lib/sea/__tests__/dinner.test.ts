import { describe, expect, it } from 'vitest';
import { newLook, settle, stepLook } from '../look';
import { SERVING, SHIRTS } from '../mother';
import { ASHORE } from '../rescue';
import { startNight, stepWorld } from '../step';
import { newWorld, NO_INPUT } from '../world';
import { seeded } from './players';

const STEP = 1 / 60;
const SCENE = { view: { width: 1440, height: 900, bottom: 650 }, playing: true, invited: false };
const EATERS = ['father', 'twinA', 'twinB', 'mother'] as const;

/** Home again at dawn, with the turtle or without, and after a flood or a storm or not. */
function home({ turtle = false, weathered = false } = {}) {
  const world = newWorld(1);
  const look = newLook();
  const random = seeded(7);
  Object.assign(world, { phase: 'back' });
  Object.assign(world.boat, { x: 7, facing: -1 });
  world.aboard.turtle = turtle;
  if (turtle) Object.assign(world.rescue, { who: 'turtle', state: 'saved', x: 80 });
  settle(look, world, SCENE, STEP, random);
  if (weathered) Object.assign(look.mum, { asadoIn: true, washingIn: true, shirts: 0 });
  Object.assign(world, { phase: 'dawn', since: 0 });

  /** The evening, a frame at a time. */
  const evening = (seconds: number, watch: (at: number) => void = () => undefined) => {
    for (let at = 0; at < seconds; at += STEP) {
      world.time += STEP;
      world.since += STEP;
      if (world.phase === 'dawn' && world.since >= 9) Object.assign(world, { phase: 'morning', since: 0 });
      stepLook(look, world, SCENE, STEP, random);
      watch(at);
    }
  };
  return { world, look, random, evening };
}

/** When each thing first came about. */
function firsts(into: Record<string, number>, at: number, now: Record<string, boolean>): void {
  for (const [name, so] of Object.entries(now)) if (so && into[name] === undefined) into[name] = at;
}

describe('after the dance', () => {
  it('feeds the turtle, then makes the salteñas, hands them round and only then are they eaten', () => {
    const { look, evening } = home({ turtle: true });
    const when: Record<string, number> = {};
    const early: string[] = [];
    evening(80, (at) => {
      const { mum, creatures } = look;
      firsts(when, at, { fed: mum.fed, baked: mum.baked, served: mum.served === SERVING.length, dined: mum.dined, ashore: creatures.turtle.z === ASHORE.fire.z });
      EATERS.forEach((who) => {
        const turn = SERVING.findIndex((each) => each.who === who);
        const due = turn < 0 ? SERVING.length : turn + 1;
        if (look.meal[who].x > 0.05 && mum.served < due) early.push(`${who} at ${at.toFixed(1)}`);
      });
    });
    expect(early).toEqual([]);
    expect(when.fed).toBeLessThan(when.baked!);
    expect(when.baked).toBeLessThan(when.served!);
    expect(when.served).toBeLessThan(when.dined!);
    // Only once fed does she come up to the fire.
    expect(when.ashore).toBeGreaterThan(when.fed!);
    expect(look.creatures.turtle.x).toBeCloseTo(ASHORE.fire.x, 1);
  });

  it('brings back what a flood or a storm drove in before the meal, and the washing after it', () => {
    const { look, evening } = home({ weathered: true });
    const when: Record<string, number> = {};
    let early = 0;
    evening(90, (at) => {
      const { mum } = look;
      firsts(when, at, { out: !mum.asadoIn, baked: mum.baked, dined: mum.dined, hung: !mum.washingIn });
      if (!mum.dined && mum.shirts > 0) early += 1;
    });
    expect(when.out).toBeLessThan(when.baked!);
    expect(early).toBe(0);
    expect(when.hung).toBeGreaterThan(when.dined!);
    expect(look.mum.shirts).toBe(SHIRTS);
  });

  it('does it all again after the next trip', () => {
    const { world, look, random, evening } = home({ turtle: true });
    evening(80);
    expect([look.mum.fed, look.mum.baked, look.mum.dined]).toEqual([true, true, true]);
    expect(startNight(world)).toBe(true);
    for (let at = 0; at < 3; at += STEP) {
      stepWorld(world, NO_INPUT, random, STEP);
      stepLook(look, world, SCENE, STEP, random);
    }
    expect([look.mum.fed, look.mum.baked, look.mum.served, look.mum.dined, look.mum.turtleBeached]).toEqual([false, false, 0, false, false]);
  });
});
