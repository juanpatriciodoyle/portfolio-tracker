/** What a crossing brings besides danger: friends to save, rare sights, the crab, the keys taught once, and good timing. */
import { describe, expect, it } from 'vitest';
import { BOAT } from '../boat';
import { COURSE, placeOn } from '../course';
import { CRAB, newCrab, stepCrab } from '../crab';
import { LINGER, REST, TEACH } from '../cues';
import type { Cue } from '../cueState';
import { levelOf, newKept, readSound, soundEntry } from '../keep';
import { LIGHT } from '../light';
import { friendFor, newRescue, RESCUE, stepRescue, type Meeting } from '../rescue';
import { carried, newSight, SIGHT, stepSight } from '../sight';
import { startNight, stepWorld } from '../step';
import { arrive } from '../threats/shark';
import { newWorld, NO_INPUT, PLACES, STEP, type Input, type SeaEvent, type World } from '../world';
import { PERFECT, playNight, seeded } from './players';

const dice = seeded(5);
const step = (world: World, input: Partial<Input> = {}): SeaEvent[] => stepWorld(world, { ...NO_INPUT, ...input }, dice);
function run(world: World, seconds: number, input: (world: World) => Partial<Input> = () => ({})): SeaEvent[] {
  const events: SeaEvent[] = [];
  for (let into = 0; into < seconds; into += STEP) events.push(...step(world, input(world)));
  return events;
}
const types = (events: SeaEvent[]) => events.map((event) => event.type);

describe('what is remembered', () => {
  it('has the sound on for a first visit, or when the entry is damaged', () => {
    for (const raw of [null, '', 'x', '3', '{}', '{"sound":"off"}']) expect(readSound(raw)).toBe(true);
  });

  it('keeps the sound as it was left, whatever else an older entry holds', () => {
    expect(readSound(soundEntry(false))).toBe(false);
    expect(readSound(soundEntry(true))).toBe(true);
    expect(readSound('{"trips":4,"saved":["dog"],"turn":3,"learnt":["shark"],"sound":false}')).toBe(false);
  });

  it('starts every visit with nothing won and nothing taught', () => {
    expect(newKept()).toEqual({ trips: 0, saved: [], turn: 0, learnt: [] });
  });

  it('gives a level more for every trip won, up to the sixth', () => {
    expect([0, 1, 4, 5, 9].map(levelOf)).toEqual([1, 2, 5, 6, 6]);
  });
});

describe('a friend adrift', () => {
  const meeting = (over: Partial<Meeting> = {}): Meeting => ({ course: { leg: 1, far: COURSE.interlude, scene: 'rescue', friend: 1, sight: 0 }, boatX: placeOn(1, COURSE.there), vx: 0, lit: () => false, shining: false, due: () => 'dog', ...over });

  it('brings the dog, the turtle and the fisherman in turn, the dog only until it lives at home', () => {
    expect([0, 1, 2, 3].map((turn) => friendFor(turn, []))).toEqual(['dog', 'turtle', 'fisher', 'dog']);
    expect([0, 1, 2].map((turn) => friendFor(turn, ['dog']))).toEqual(['turtle', 'fisher', 'turtle']);
  });

  it('is lifted in by a girl when the boat stops beside the dog, and not while it goes by', () => {
    const rescue = newRescue();
    expect(stepRescue(rescue, meeting({ vx: 3 }), STEP)).toBe('found');
    for (let i = 0; i < 200; i += 1) stepRescue(rescue, meeting({ vx: 3 }), STEP);
    expect(rescue.progress).toBe(0);
    let news = null;
    for (let i = 0; i < 400 && news !== 'saved'; i += 1) news = stepRescue(rescue, meeting(), STEP);
    expect(news).toBe('saved');
  });

  it('frees the turtle only while the light is held beside it', () => {
    const rescue = newRescue();
    for (let i = 0; i < 400; i += 1) stepRescue(rescue, meeting({ due: () => 'turtle' }), STEP);
    expect(rescue.state).toBe('adrift');
    // Held on the move, or from too far off, it does nothing.
    for (let i = 0; i < 300; i += 1) stepRescue(rescue, meeting({ due: () => 'turtle', shining: true, vx: 3 }), STEP);
    expect(rescue.state).toBe('adrift');
    for (let i = 0; i < 300; i += 1) stepRescue(rescue, meeting({ due: () => 'turtle', shining: true }), STEP);
    expect(rescue.state).toBe('saved');
  });

  it('lights the fisherman’s lamp from a distance, without stopping', () => {
    const rescue = newRescue();
    const from = meeting({ due: () => 'fisher', boatX: placeOn(1, COURSE.there - RESCUE.seen + 1), vx: 3, lit: () => true });
    for (let i = 0; i < 200; i += 1) stepRescue(rescue, from, STEP);
    expect(rescue.state).toBe('saved');
  });

  it('is left behind, with no harm done, when nobody stops', () => {
    const rescue = newRescue();
    stepRescue(rescue, meeting({ vx: 3 }), STEP);
    expect(stepRescue(rescue, meeting({ boatX: rescue.x + RESCUE.past + 0.1, vx: 3 }), STEP)).toBe('lost');
  });

  /** Out at sea on the crossing that has this trip's friend. */
  function trip(turn: number): World {
    const world = newWorld(1);
    world.memory.turn = turn;
    startNight(world);
    Object.assign(world.course, { friend: 1, sight: 0 });
    step(world);
    // The trip's own draw, made as it set out, put by for this one.
    Object.assign(world.course, { friend: 1, sight: 0 });
    world.boat.x = placeOn(1, COURSE.there);
    world.course.far = COURSE.interlude;
    step(world);
    expect(world.rescue.state).toBe('adrift');
    return world;
  }

  it('takes the next hit on the turtle’s shell', () => {
    const world = trip(1);
    world.aboard.turtle = true;
    // Back among the sharks, the friend left to the other crossing.
    Object.assign(world.course, { friend: -1, far: 0 });
    world.boat.x = placeOn(1, COURSE.sharks + 16);
    arrive(world.sharks[0]!, world.boat.x, 1, true);
    Object.assign(world.sharks[0]!, { mode: 'lunge', time: 0.69, lunge: 0.7, x: world.boat.x, y: 0, fromX: world.boat.x, aimX: world.boat.x });
    const events = types(run(world, 0.1));
    expect(events).toContain('shield');
    expect(events).not.toContain('bite');
    expect(world.wound.hits).toBe(0);
    expect(world.aboard.turtle).toBe(false);
    // It strikes the shell and falls back: its jaws never close on him.
    expect(world.sharks[0]!.mode).toBe('fall');
  });

  it('fills the lantern twice as fast with the fisherman beside them', () => {
    const filled = (fisher: boolean) => {
      const world = trip(2);
      world.aboard.fisher = fisher;
      world.lantern.charge = 0;
      run(world, 2);
      return world.lantern.charge;
    };
    expect(filled(true)).toBeCloseTo(2 * filled(false), 1);
  });

  it('barks before a danger shows, once the dog is aboard', () => {
    const world = trip(0);
    world.aboard.dog = true;
    Object.assign(world.course, { friend: -1, far: 0 });
    world.boat.x = PLACES.homeHarbour + COURSE.sharks + 3;
    world.director.arrival = 0.9;
    expect(types(step(world))).toContain('bark');
  });
});

describe('a rare sight', () => {
  const watching = (over = {}) => ({ course: { leg: -1 as const, far: COURSE.interlude, scene: 'sight' as const, friend: 1 as const, sight: -1 as const }, boatX: 70, lit: () => false, random: () => 0, ...over });

  it('is a whale that lifts the boat and carries it, then lets it down', () => {
    const sight = newSight();
    expect(stepSight(sight, watching(), STEP)).toBe('whale');
    for (let i = 0; i < (SIGHT.whale.seconds / 2) * 120; i += 1) stepSight(sight, watching(), STEP);
    expect(carried(sight).lift).toBeCloseTo(SIGHT.whale.lift, 1);
    expect(carried(sight).push).toBeGreaterThan(1);
    for (let i = 0; i < SIGHT.whale.seconds * 120; i += 1) stepSight(sight, watching(), STEP);
    expect(carried(sight)).toEqual({ lift: 0, push: 0 });
  });

  it('is a ghost ship that lights its lamps one by one while it is shone on', () => {
    const sight = newSight();
    expect(stepSight(sight, watching({ random: () => 0.4 }), STEP)).toBe('ghost');
    for (let i = 0; i < 120; i += 1) stepSight(sight, watching({ lit: () => true }), STEP);
    expect(sight.lamps).toBe(Math.floor(1 / SIGHT.ghost.each));
    for (let i = 0; i < 400; i += 1) stepSight(sight, watching({ lit: () => true }), STEP);
    expect(sight.lamps).toBe(SIGHT.ghost.lamps);
  });
});

describe('the crab', () => {
  it('walks after the boat, stops and lifts its claws in the light, and goes on again', () => {
    const crab = newCrab(10);
    for (let i = 0; i < 600; i += 1) stepCrab(crab, 30, false, STEP);
    expect(crab.x).toBeGreaterThan(14);
    const at = crab.x;
    stepCrab(crab, 30, true, STEP);
    for (let i = 0; i < CRAB.pose * 110; i += 1) stepCrab(crab, 30, false, STEP);
    expect(crab.x).toBeCloseTo(at, 5);
    expect(crab.posed).toBeGreaterThan(0);
    for (let i = 0; i < 600; i += 1) stepCrab(crab, 30, false, STEP);
    expect(crab.x).toBeGreaterThan(at + 1);
  });
});

describe('the keys, taught once', () => {
  /** Out in the sharks' stretch, with the shark's fin up beside them and nothing else on its way. */
  function met(learnt: Cue[] = []): World {
    const world = newWorld(1, ['waves']);
    world.memory.learnt.push(...learnt);
    startNight(world);
    world.boat.x = PLACES.homeHarbour + COURSE.sharks + 2;
    step(world);
    world.director.arrival = Number.POSITIVE_INFINITY;
    arrive(world.sharks[0]!, world.boat.x, 1, true);
    lurking(world);
    step(world);
    return world;
  }
  /** Keeps the shark hunting beside the boat, where it can be taught. */
  const lurking = (world: World) => Object.assign(world.sharks[0]!, { mode: 'stalk', time: 0, stalk: 99, x: world.boat.x + 1, y: -3 });
  /** How long, in the sea's seconds, a moment stays up while the shark stays. */
  function upFor(world: World): number {
    let steps = 0;
    for (; world.cue.now !== null && steps < 10_000; steps += 1) {
      lurking(world);
      step(world);
    }
    return steps * STEP;
  }

  it('slows for two real seconds at the most, unanswered', () => {
    const world = met();
    expect(world.cue.now).toBe('shark');
    const up = upFor(world);
    expect(up).toBeGreaterThan(LINGER - 0.05);
    expect(up / TEACH.pace).toBeLessThanOrEqual(2);
  });

  it('is not shown again, done or not', () => {
    const world = met();
    expect(world.memory.learnt).toContain('shark');
    upFor(world);
    // That shark gone and another come.
    world.sharks[0]!.mode = 'gone';
    run(world, REST + 0.5);
    arrive(world.sharks[0]!, world.boat.x, 1, true);
    lurking(world);
    step(world);
    expect(world.cue.now).toBeNull();
  });

  it.each<[string, Partial<Input>]>([
    ['a hop', { hop: true }],
    ['the light', { light: true }],
  ])('ends as soon as it is answered with %s', (_name, answer) => {
    const world = met();
    step(world, answer);
    expect(world.cue.now).toBeNull();
  });

  it('waits until the fin is near enough to be made out', () => {
    const world = met(['shark']);
    world.memory.learnt.length = 0;
    lurking(world).x = world.boat.x + 9;
    step(world);
    expect(world.cue.now).toBeNull();
    lurking(world).x = world.boat.x + 5;
    step(world);
    expect(world.cue.now).toBe('shark');
  });

  it('keeps its time though what brought it drops out of reach', () => {
    const world = met();
    lurking(world).x = world.boat.x + 20;
    step(world);
    expect(world.cue.now).toBe('shark');
  });

  it('is kept for later while its answer is already being given', () => {
    const world = met(['shark']);
    world.memory.learnt.length = 0;
    lurking(world);
    step(world, { light: true });
    expect([world.cue.now, world.memory.learnt]).toEqual([null, []]);
    lurking(world);
    step(world);
    expect(world.cue.now).toBe('shark');
  });

  it('slows nothing for what was taught on an earlier visit', () => {
    expect(met(['shark']).cue.now).toBeNull();
  });

  it('leaves a moment at full pace before the next, however many are waiting', () => {
    const world = met();
    // A friend in sight too, out of reach, while the shark's moment is up.
    Object.assign(world.rescue, { who: 'dog', state: 'adrift', x: world.boat.x + RESCUE.reach + 3 });
    expect(world.cue.now).toBe('shark');
    upFor(world);
    const gap = () => {
      let steps = 0;
      for (; world.cue.now === null && steps < 10_000; steps += 1) {
        lurking(world);
        step(world);
      }
      return steps * STEP;
    };
    expect(gap()).toBeGreaterThanOrEqual(REST - STEP);
    expect(world.cue.now).toBe('dog');
  });
});

describe('a move at the last instant', () => {
  /** A shark a moment from biting. */
  function lunging(left: number): World {
    const world = newWorld(1, ['waves']);
    startNight(world);
    world.boat.x = PLACES.homeHarbour + COURSE.sharks + 4;
    step(world);
    world.director.arrival = Number.POSITIVE_INFINITY;
    arrive(world.sharks[0]!, world.boat.x, 1, true);
    Object.assign(world.sharks[0]!, { mode: 'lunge', time: 1 - left, lunge: 1, x: world.boat.x + 0.5, y: -1.5, fromX: world.boat.x + 0.9, fromY: -3.6, aimX: world.boat.x });
    world.lantern.charge = 1;
    return world;
  }

  it('gives a third of the lantern back and a surge, when it gets them through', () => {
    const world = lunging(0.32);
    let hopped = false;
    const events = types(run(world, 1.2, () => ({ hop: !hopped && (hopped = true) })));
    expect(events).toContain('miss');
    expect(events).toContain('perfect');
    expect(world.lantern.charge).toBeGreaterThan(1 + LIGHT.reward);
  });

  it('gives nothing for a hop made long before it', () => {
    const world = lunging(0.9);
    let hopped = false;
    const events = types(run(world, 1.4, () => ({ hop: !hopped && (hopped = true) })));
    expect(events).not.toContain('perfect');
  });

  it('surges the boat on for a moment', () => {
    const world = lunging(0.32);
    let hopped = false;
    run(world, 0.9, () => ({ hop: !hopped && (hopped = true) }));
    expect(world.boat.surge).toBeGreaterThan(0);
    expect(world.boat.surge).toBeLessThanOrEqual(BOAT.surge.seconds);
  });
});

describe('a whole trip', () => {
  it('comes home with its trip counted', () => {
    const watched: World[] = [];
    playNight(PERFECT, 3, (world) => {
      watched.length = 0;
      watched.push(world);
    });
    expect(watched[0]!.memory.trips).toBeGreaterThanOrEqual(1);
  });
});
