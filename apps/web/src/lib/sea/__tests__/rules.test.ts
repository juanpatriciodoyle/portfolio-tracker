import { describe, expect, it } from 'vitest';
import { BOAT } from '../boat';
import { COURSE } from '../course';
import { LIGHT } from '../light';
import { NIGHTS_BUILT, paceOf, QUICKEST } from '../nights';
import { nextTurn, piecesOf } from '../locks/lock';
import { judge, newQuality, QUALITY } from '../quality';
import { newStar, STAR, stepStar, type Sky } from '../star';
import { CLIMB, BOARD_SECONDS, DISEMBARK_SECONDS, startNight, stepWorld } from '../step';
import { SHARK, type Shark } from '../threats/shark';
import { lanternAt, LIVES, newWorld, NO_INPUT, PLACES, STEP, type Input, type SeaEvent, type World } from '../world';
import { AVERAGE, ON_CI, PERFECT, playNight, seeded } from './players';

const dice = () => seeded(1);

/** Out on the open sea, with nothing else on its way. */
function atSea(x = 40): World {
  const world = newWorld(1);
  startNight(world);
  world.boat.x = x;
  world.director.arrival = Number.POSITIVE_INFINITY;
  // Her window has had its showing for the lantern, so a bite here holds nothing off.
  world.glimpse.done.push('send');
  return world;
}

/** A shark about to bite in `after` seconds, straight up under the boat. */
function lunging(world: World, after: number): Shark {
  const shark = world.sharks[0]!;
  Object.assign(shark, { mode: 'lunge', time: 0, lunge: after, fromX: world.boat.x, fromY: SHARK.depth, x: world.boat.x, y: SHARK.depth, aimX: world.boat.x, side: 1, lit: 0 });
  return shark;
}

/** Steps for that many seconds, keeping what happened. `input` may change with the time into it. */
function run(world: World, seconds: number, input: (into: number) => Partial<Input> = () => ({})): SeaEvent[] {
  const random = dice();
  const events: SeaEvent[] = [];
  for (let into = 0; into < seconds; into += STEP) events.push(...stepWorld(world, { ...NO_INPUT, ...input(into) }, random));
  return events;
}

const types = (events: SeaEvent[]) => events.map((event) => event.type);
/** True for the one step on which `into` passes `at`. */
const at = (into: number, moment: number) => into >= moment && into < moment + STEP;

describe('three lives', () => {
  /** A bite that lands, straight up under the boat. */
  const bite = (world: World) => {
    lunging(world, 0.8);
    return types(run(world, 0.85));
  };

  it('puts the lantern out for eight seconds at a bite, and relights it', () => {
    const world = atSea();
    expect(bite(world)).toContain('bite');
    expect(world.lantern.dark).toBeGreaterThan(LIGHT.dark - 0.1);
    world.sharks.forEach((shark) => (shark.mode = 'gone'));
    world.director.arrival = Number.POSITIVE_INFINITY;
    // Back in harbour, where nothing hunts, the lantern comes back by itself.
    world.boat.x = 7;
    expect(types(run(world, LIGHT.dark))).toContain('relit');
    expect(world.lantern.dark).toBe(0);
  });

  it('takes a life with each bite, even in the dark, and ends the trip only at the third', () => {
    const world = atSea();
    for (let life = 1; life < LIVES; life += 1) {
      const events = bite(world);
      expect(events).toContain('dark');
      expect(events).not.toContain('lost');
      expect(world.phase).toBe('out');
    }
    expect(world.wound.hits).toBe(LIVES - 1);
    expect(bite(world)).toContain('lost');
    expect(world.phase).toBe('washing');
    // The sea carries them safely home.
    run(world, 8);
    expect(world.phase).toBe('ashore');
    expect(world.boat.x).toBeCloseTo(PLACES.aground, 1);
    // And the next trip starts with all three again.
    expect(startNight(world)).toBe(true);
    run(world, 1.3);
    expect(world.wound.hits).toBe(0);
  });

  it('starts the eight seconds of dark again at a bite in the dark', () => {
    const world = atSea();
    world.lantern.dark = 0.5;
    bite(world);
    expect(world.lantern.dark).toBeGreaterThan(LIGHT.dark - 0.1);
  });

  it('marks the father, and only him, with every bite', () => {
    const world = atSea();
    bite(world);
    expect(world.wound.hits).toBe(1);
  });
});

describe('getting out of the way', () => {
  it('takes the hull over the jaws with a hop', () => {
    const world = atSea();
    lunging(world, 0.9);
    const events = types(run(world, 0.95, (into) => ({ hop: at(into, 0.45) })));
    expect(events).toContain('miss');
    expect(events).not.toContain('bite');
  });

  it('is bitten by a hop made too late', () => {
    const world = atSea();
    lunging(world, 0.9);
    expect(types(run(world, 0.95, (into) => ({ hop: at(into, 0.82) })))).toContain('bite');
  });

  it('throws it back with a tap at the very instant, and drinks back a third', () => {
    const world = atSea();
    world.lantern.charge = 1;
    lunging(world, 0.9);
    const events = types(run(world, 0.95, (into) => ({ press: at(into, 0.8), light: into >= 0.8 })));
    expect(events).toContain('flash');
    expect(events).not.toContain('bite');
    expect(world.lantern.charge).toBeGreaterThan(2);
  });

  it('never counts mashing as a tap', () => {
    const world = atSea();
    lunging(world, 0.9);
    const events = types(run(world, 0.95, (into) => ({ press: Math.floor(into / 0.1) !== Math.floor((into - STEP) / 0.1), light: false })));
    expect(events).not.toContain('flash');
    expect(events).toContain('bite');
  });

  it('drives it back with light held on it for 0.7 s, and no less', () => {
    const world = atSea();
    const shark = world.sharks[0]!;
    Object.assign(shark, { mode: 'stalk', time: 0, stalk: 60, x: world.boat.x + 0.9, y: SHARK.depth, side: 1 });
    const aim = { x: shark.x, y: shark.y };
    expect(types(run(world, 0.6, () => ({ light: true, aim })))).not.toContain('repel');
    expect(types(run(world, 0.45, () => ({ light: true, aim: { x: shark.x, y: shark.y } })))).toContain('repel');
    expect(shark.mode).toBe('circle');
  });
});

describe('the light on the water', () => {
  it('slows a shark, and after 0.7 s keeps it away for about six', () => {
    const world = atSea();
    const lit = world.sharks[0]!;
    Object.assign(lit, { mode: 'stalk', time: 0, stalk: 60, x: world.boat.x + 0.9, y: SHARK.depth, side: 1 });
    run(world, 0.5, () => ({ light: true, aim: { x: lit.x, y: lit.y } }));
    // Its own time has run slower than the clock.
    expect(lit.time).toBeLessThan(0.5 * 0.75);
    run(world, 0.3, () => ({ light: true, aim: { x: lit.x, y: lit.y } }));
    expect(lit.mode).toBe('circle');
    world.boat.x = 40;
    run(world, 5.5);
    expect(lit.mode).toBe('circle');
    run(world, 1);
    expect(lit.mode).not.toBe('circle');
  });

  it('holds the jaws shut a moment after a bite, then lets go', () => {
    const world = atSea();
    const shark = lunging(world, 0.6);
    run(world, 0.65);
    expect(shark.mode).toBe('bite');
    run(world, SHARK.hold);
    expect(shark.mode).toBe('fall');
  });

  it('takes the hop high and long enough to clear a bite', () => {
    // How long before the bite a hop must be made: too late or too early, and the jaws find them.
    const bitten = (before: number) => {
      const world = atSea();
      lunging(world, 1.2);
      return types(run(world, 1.25, (into) => ({ hop: at(into, 1.2 - before) }))).includes('bite');
    };
    expect([0.15, 0.95].map(bitten)).toEqual([true, true]);
    expect([0.3, 0.5, 0.75].map(bitten)).toEqual([false, false, false]);
    // The hull leaps well above a metre.
    const world = atSea();
    let highest = 0;
    run(world, 1.2, (into) => {
      highest = Math.max(highest, world.boat.air);
      return { hop: into === 0 };
    });
    expect(highest).toBeGreaterThan(1.3);
    expect(highest).toBeGreaterThan(BOAT.clear);
  });

  it('always leaves time to hop again between one bite and the next', () => {
    // A hop made at the last moment for one bite is over with time to make another for the next, a reaction and more.
    const hop = BOAT.crouch + (2 * BOAT.leap) / BOAT.gravity + BOAT.settle;
    const lastMoment = BOAT.crouch + (BOAT.leap - Math.sqrt(BOAT.leap ** 2 - 2 * BOAT.gravity * BOAT.clear)) / BOAT.gravity;
    expect(SHARK.apart - hop).toBeGreaterThan(0.1);
    expect(SHARK.apart - hop + lastMoment).toBeGreaterThan(QUICKEST / 2);
  });

  it('has one shark, and no second comes while it is still about', () => {
    const world = atSea(PLACES.homeHarbour + COURSE.sharks + 2);
    run(world, STEP);
    expect(world.course.scene).toBe('sharks');
    expect(world.sharks).toHaveLength(1);
    // Due again while one is leaving, and after blood has called: it waits for that one to be gone.
    for (const mode of ['flee', 'circle', 'stalk'] as const) {
      Object.assign(world.sharks[0]!, { mode, time: 0, stalk: 60, wait: 60, x: world.boat.x + 3, y: SHARK.depth });
      world.director.arrival = 0;
      run(world, 0.5);
      expect(world.sharks[0]!.mode).toBe(mode);
    }
    world.sharks[0]!.mode = 'gone';
    world.director.arrival = 0;
    run(world, STEP);
    expect(world.sharks[0]!.mode).toBe('approach');
  });
});

describe('a shooting star', () => {
  const sky = (over: Partial<Sky> = {}): Sky => ({ boatX: 40, facing: 1, atSea: true, homeward: false, from: 12, to: 98, ...over });
  /** Steps a star on for that long, keeping what it tells. */
  const watch = (star: ReturnType<typeof newStar>, seconds: number, at_: Sky, random: () => number) => {
    const news: string[] = [];
    for (let into = 0; into < seconds; into += STEP) {
      const told = stepStar(star, at_, STEP, random);
      if (told) news.push(told);
    }
    return news;
  };

  it('crosses on every crossing, and comes down once a trip', () => {
    const random = seeded(3);
    let fallen = 0;
    for (let trip = 0; trip < 200; trip += 1) {
      let star = newStar();
      let down = 0;
      for (const homeward of [false, true]) {
        star = newStar(star.fallen);
        expect(watch(star, 8, sky({ homeward }), random)).toEqual(['star']);
        if (star.falls) down += 1;
      }
      expect(down).toBe(1);
      fallen += down;
    }
    expect(fallen).toBe(200);
  });

  it('floats seven seconds, and waits for nothing but the boat', () => {
    const star = Object.assign(newStar(), { state: 'floating' as const, x: 48 });
    expect(watch(star, STAR.floating - 0.5, sky(), seeded(1))).toEqual([]);
    expect(star.state).toBe('floating');
    watch(star, 1, sky(), seeded(1));
    expect(star.state).toBe('gone');
    const caught = Object.assign(newStar(), { state: 'floating' as const, x: 48 });
    expect(watch(caught, 0.5, sky({ boatX: 47 }), seeded(1))).toEqual(['caught']);
    expect(caught.state).toBe('held');
  });

  it('relights a dark lantern, costs nothing and drives the sharks off', () => {
    const world = atSea();
    world.lantern.dark = 5;
    Object.assign(world.star, { state: 'floating', x: world.boat.x + 0.5, time: 0 });
    const shark = world.sharks[0]!;
    Object.assign(shark, { mode: 'stalk', time: 0, stalk: 60, x: world.boat.x + 0.9, y: SHARK.depth, side: 1 });
    const events = types(run(world, 0.1));
    expect(events).toEqual(expect.arrayContaining(['caught', 'relit', 'repel']));
    expect(world.lantern.dark).toBe(0);
    expect(shark.mode).toBe('circle');
    run(world, 3, () => ({ light: true }));
    expect(world.lantern.charge).toBe(LIGHT.full);
    run(world, STAR.held);
    expect(world.star.state).toBe('gone');
  });
});

describe('the levels', () => {
  it('make each trip won harder than the last', () => {
    const first = paceOf(1, 'out');
    const sixth = paceOf(NIGHTS_BUILT, 'out');
    expect(sixth.lunge[1]).toBeLessThan(first.lunge[1]);
    expect(sixth.stalk[0]).toBeLessThan(first.stalk[0]);
    expect(sixth.away).toBeLessThan(first.away);
    // And never a lunge quicker than a person can answer.
    for (const kind of ['out', 'back', 'frenzy'] as const) expect(paceOf(NIGHTS_BUILT, kind).lunge[0]).toBeGreaterThanOrEqual(QUICKEST);

    const world = atSea(9);
    Object.assign(world, { phase: 'back' });
    run(world, 5, () => ({ drive: -1 }));
    expect(world.night).toBe(2);
  });
});

describe('a slower computer', () => {
  it('gives up sharpness, then the reflections, and stays there', () => {
    const quality = newQuality();
    for (let i = 0; i < QUALITY.stretch * 3; i += 1) judge(quality, 1 / 60);
    expect(quality.level).toBe(0);
    for (let i = 0; i < QUALITY.stretch; i += 1) judge(quality, 1 / 30);
    expect(quality.level).toBe(1);
    // A tab set aside is no slow machine.
    for (let i = 0; i < QUALITY.stretch * 4; i += 1) judge(quality, 2);
    expect(quality.level).toBe(1);
    for (let i = 0; i < QUALITY.stretch * 4; i += 1) judge(quality, 1 / 30);
    expect(quality.level).toBe(QUALITY.levels);
  });
});

describe('the lantern', () => {
  it('lasts four seconds and takes ten to fill', () => {
    const world = atSea();
    run(world, LIGHT.full - 0.1, () => ({ light: true }));
    expect(world.lantern.shining).toBe(true);
    run(world, 0.2, () => ({ light: true }));
    expect(world.lantern.shining).toBe(false);
    run(world, LIGHT.refill - 0.3);
    expect(world.lantern.charge).toBeLessThan(LIGHT.full);
    run(world, 0.4);
    expect(world.lantern.charge).toBeCloseTo(LIGHT.full, 5);
  });

  it('points from the mast at whatever the mouse points at', () => {
    const world = atSea();
    const aim = { x: world.boat.x + 6, y: -3 };
    run(world, 0.5, () => ({ aim }));
    const lamp = lanternAt(world);
    expect(world.lantern.aim).toBeCloseTo(Math.atan2(aim.y - lamp.y, aim.x - lamp.x), 1);
  });
});

describe('the sea', () => {
  it.each([
    ['home', 7],
    ['the island', PLACES.islandHarbour + 2],
  ])('never bites anyone waiting off %s', (_shore, x) => {
    const world = newWorld(1);
    startNight(world);
    world.boat.x = x;
    const events = types(run(world, 40));
    expect(events).not.toContain('bite');
    expect(world.sharks.every((shark) => shark.mode === 'gone')).toBe(true);
  });

  it('comes back and strikes again within about four seconds of a bite', () => {
    const world = atSea(30);
    lunging(world, 0.8);
    expect(types(run(world, 0.85))).toContain('bite');
    expect(types(run(world, 4))).toContain('lunge');
  });

  it.skipIf(ON_CI)('never brings two bites closer together than can be answered', () => {
    for (let seed = 1; seed <= 40; seed += 1) {
      const skill = seed % 2 ? PERFECT : AVERAGE;
      let previous = Number.NEGATIVE_INFINITY;
      let time = 0;
      playNight(skill, seed, (world) => {
        time = world.time;
        const bitingNow = world.sharks.some((shark) => shark.mode === 'lunge' && shark.lunge - shark.time <= STEP);
        if (!bitingNow || time - previous < STEP * 2) return;
        expect(time - previous).toBeGreaterThanOrEqual(SHARK.apart - STEP * 3);
        previous = time;
      });
    }
  });
});

describe('the night', () => {
  it('wins with the sunrise on coming home, and waits to be played again', () => {
    const world = atSea(9);
    Object.assign(world, { phase: 'back' });
    const events = types(run(world, 5, () => ({ drive: -1 })));
    expect(events.filter((type) => type === 'won')).toHaveLength(1);
    run(world, 10);
    expect(world.phase).toBe('morning');
    expect(startNight(world)).toBe(true);
    run(world, 1.3);
    expect(world.phase).toBe('out');
    expect(world.boat.x).toBeCloseTo(PLACES.mooring, 0);
    expect(world.veil).toBeNull();
  });

  it('cannot be started again half way', () => {
    const world = atSea();
    expect(startNight(world)).toBe(false);
  });
});

describe('the climb up the lighthouse', () => {
  /** At the pier, the light still to be brought up. */
  function ashore(): World {
    const world = atSea(PLACES.dock - 0.3);
    run(world, STEP * 2);
    expect(world.phase).toBe('lamp');
    return world;
  }
  const inside = DISEMBARK_SECONDS + CLIMB.door + 0.1;
  /** One right turn, then a pause, until the lock before him is open. */
  function open(world: World): SeaEvent[] {
    const events: SeaEvent[] = [];
    while (world.tower.lock) events.push(...stepWorld(world, { ...NO_INPUT, pick: nextTurn(world.tower.lock) }, dice()), ...run(world, 0.2));
    return events;
  }

  it('goes floor by floor, one lock to each, and lights the lamp at the top', () => {
    const world = ashore();
    run(world, inside);
    const kinds: string[] = [];
    for (let floor = 0; floor < 3; floor += 1) {
      expect(world.tower.climb).toBeCloseTo(floor);
      kinds.push(world.tower.lock!.kind);
      expect(world.lighthouse.lit).toBe(false);
      expect(types(open(world))).toContain('open');
      run(world, CLIMB.floor);
    }
    expect(kinds).toEqual(['shutters', 'gears', 'candles']);
    expect(world.lighthouse.lit).toBe(true);
    expect(world.lighthouse.period).toBe(5);
    expect(world.phase).toBe('boarding');
    run(world, BOARD_SECONDS);
    expect(world.tower.climb).toBe(-1);
    expect(world.phase).toBe('back');
  });

  it('moves along the pieces with the arrows and turns the chosen one', () => {
    const world = ashore();
    run(world, inside);
    const before = JSON.stringify(world.tower.lock);
    stepWorld(world, { ...NO_INPUT, choose: -1 }, dice());
    expect(world.tower.chosen).toBe(piecesOf(world.tower.lock!) - 1);
    const events = stepWorld(world, { ...NO_INPUT, twist: 1 }, dice());
    expect(types(events)).toContain('turn');
    expect(JSON.stringify(world.tower.lock)).not.toBe(before);
  });

  it('glimmers after twenty seconds with nothing gained, counts it as help, and sweeps the less often for it', () => {
    const world = ashore();
    run(world, inside + CLIMB.glimmer - 1);
    expect(world.tower.glimmer).toBeNull();
    run(world, 1.5);
    expect(world.tower.glimmer).toBe(nextTurn(world.tower.lock!)!.piece);
    expect(world.tower.helps).toBe(1);
    // Turned, it stops glimmering and the count starts again.
    stepWorld(world, { ...NO_INPUT, pick: nextTurn(world.tower.lock!) }, dice());
    expect(world.tower.glimmer).toBeNull();
    open(world);
    for (let floor = 1; floor < 3; floor += 1) {
      run(world, CLIMB.floor + 0.1);
      open(world);
    }
    run(world, CLIMB.floor + 0.1);
    expect(world.lighthouse.period).toBe(6);
  });

  it('goes straight to the top with the word of the day, sweeping the less often for each help it took', () => {
    const world = ashore();
    run(world, inside, () => ({ word: 'ready' }));
    expect(world.tower.bar).toBe('word');
    expect(world.tower.lock).toBeNull();
    run(world, STEP, () => ({ word: 'ready', solved: { helps: 3 } }));
    run(world, CLIMB.floor * 3 + 0.1);
    expect(world.lighthouse.lit).toBe(true);
    expect(world.lighthouse.period).toBe(8);
    // However much help, the lighthouse still sweeps.
    const helped = ashore();
    run(helped, inside, () => ({ word: 'ready' }));
    run(helped, STEP, () => ({ solved: { helps: 20 } }));
    run(helped, CLIMB.floor * 3 + 0.1);
    expect(helped.lighthouse.period).toBe(9);
  });

  it('waits at the door for a word on its way, then takes the locks', () => {
    const world = ashore();
    run(world, DISEMBARK_SECONDS + CLIMB.word - 0.5, () => ({ word: 'coming' }));
    expect(world.tower.bar).toBeNull();
    expect(world.tower.climb).toBe(-1);
    run(world, 0.6, () => ({ word: 'coming' }));
    expect(world.tower.bar).toBe('locks');
  });
});
