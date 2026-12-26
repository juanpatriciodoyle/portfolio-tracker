/** What a crossing brings besides danger: friends to save, rare sights, the crab, the keys shown once, and good timing. */
import { describe, expect, it } from 'vitest';
import { BOAT } from '../boat';
import { COURSE, placeOn } from '../course';
import { CRAB, newCrab, stepCrab } from '../crab';
import { LINGER } from '../cues';
import { levelOf, newKept, readKept } from '../keep';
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

describe('what the browser remembers', () => {
  it('is nothing on a first visit, or when the entry is damaged', () => {
    for (const raw of [null, '', 'x', '3', '{}', '{"trips":-1}', '{"trips":"two","saved":[],"turn":0,"learnt":[],"sound":true}']) expect(readKept(raw)).toEqual(newKept());
  });

  it('keeps what it knows and leaves out names it does not', () => {
    const kept = { trips: 4, saved: ['dog', 'unicorn'], turn: 3, learnt: ['hop', 'fly'], sound: false };
    expect(readKept(JSON.stringify(kept))).toEqual({ trips: 4, saved: ['dog'], turn: 3, learnt: ['hop'], sound: false });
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
    world.course.friend = -1;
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
    world.course.scene = 'sharks';
    world.course.friend = -1;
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

describe('the keys, shown once', () => {
  it('show the hop on the first lunge, slow nothing after it is done, and never show it again', () => {
    const shown = (learnt: boolean) => {
      const world = newWorld(1, ['waves']);
      if (learnt) world.memory.learnt.push('hop', 'light');
      startNight(world);
      world.boat.x = PLACES.homeHarbour + COURSE.sharks + 2;
      step(world);
      Object.assign(world.director, { arrival: Number.POSITIVE_INFINITY });
      arrive(world.sharks[0]!, world.boat.x, 1, true);
      Object.assign(world.sharks[0]!, { mode: 'lunge', time: 0.3, lunge: 0.9, x: world.boat.x + 1, y: -2, fromX: world.boat.x + 1, aimX: world.boat.x });
      step(world);
      return world;
    };
    expect(shown(true).cue.now).toBeNull();
    const world = shown(false);
    expect(world.cue.now).toBe('hop');
    step(world, { hop: true });
    expect(world.memory.learnt).toContain('hop');
    expect(world.cue.now).not.toBe('hop');
  });
});

describe('a key left unanswered', () => {
  it('gives up after a while, and comes back the next time', () => {
    const world = newWorld(1, ['waves']);
    startNight(world);
    world.boat.x = PLACES.homeHarbour + COURSE.sharks + 2;
    step(world);
    world.director.arrival = Number.POSITIVE_INFINITY;
    const lurking = () => Object.assign(world.sharks[0]!, { mode: 'stalk', time: 0, stalk: 99, x: world.boat.x + 1, y: -3 });
    arrive(world.sharks[0]!, world.boat.x, 1, true);
    lurking();
    step(world);
    expect(world.cue.now).toBe('light');
    for (let i = 0; i < (LINGER + 1) * 120; i += 1) {
      step(world);
      lurking();
    }
    expect(world.cue.now).toBeNull();
    // The shark gone and another come, it shows again.
    world.sharks[0]!.mode = 'gone';
    step(world);
    arrive(world.sharks[0]!, world.boat.x, 1, true);
    lurking();
    step(world);
    expect(world.cue.now).toBe('light');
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
