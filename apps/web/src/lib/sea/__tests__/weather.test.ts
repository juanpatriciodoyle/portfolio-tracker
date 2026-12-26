/** The five weathers: how they come, what each brings and what answers it. */
import { describe, expect, it } from 'vitest';
import { newLook, stepLook } from '../look';
import { KITCHEN_METRES } from '../mother';
import { PAPER } from '../paper';
import { COURSE } from '../course';
import { HULL } from '../hull';
import { GRACE, startNight, stepWorld } from '../step';
import { JELLY } from '../threats/jelly';
import { hunting } from '../threats/shark';
import { REEF } from '../threats/reef';
import { SPOUT } from '../threats/spout';
import { SQUID } from '../threats/squid';
import { WAVE } from '../threats/wave';
import { BREATH, breathOf, coveredFor, dangers, drawWeather, newWeather, SIGN_SECONDS, tideOf, WEATHERS, type WeatherKind } from '../weather';
import { newWorld, NO_INPUT, PLACES, STEP, type Input, type SeaEvent, type World } from '../world';
import { AVERAGE, PERFECT, playNight, seeded } from './players';

const dice = seeded(5);

/** Out at sea, past the sign, with that weather raging on that crossing and nothing else on its way. */
function raging(kind: WeatherKind, phase: 'out' | 'back' = 'out'): World {
  const world = newWorld(1, [kind, kind]);
  startNight(world);
  world.phase = phase;
  world.boat.x = phase === 'out' ? PLACES.homeHarbour + COURSE.sign + 4 : PLACES.islandHarbour - COURSE.sign - 4;
  step(world);
  world.weather.time = SIGN_SECONDS;
  step(world);
  world.weather.strength = 1;
  world.weather.next = Number.POSITIVE_INFINITY;
  for (const reef of world.weather.reefs) reef.on = false;
  return world;
}

const step = (world: World, input: Partial<Input> = {}): SeaEvent[] => stepWorld(world, { ...NO_INPUT, ...input }, dice);

function run(world: World, seconds: number, input: (world: World) => Partial<Input> = () => ({})): SeaEvent[] {
  const events: SeaEvent[] = [];
  for (let into = 0; into < seconds; into += STEP) events.push(...step(world, input(world)));
  return events;
}

const types = (events: SeaEvent[]) => events.map((event) => event.type);

describe('the weather of each crossing', () => {
  it('brings all five before any comes round again, never the same twice running', () => {
    const weather = newWeather();
    const random = seeded(3);
    const drawn = Array.from({ length: 200 }, () => drawWeather(weather, random));
    for (let i = 0; i + 5 <= drawn.length; i += 5) expect(new Set(drawn.slice(i, i + 5)).size).toBe(5);
    for (let i = 1; i < drawn.length; i += 1) expect(drawn[i]).not.toBe(drawn[i - 1]);
  });

  it('is different out and home, and the next trip carries on from the same bag', { timeout: 30_000 }, () => {
    const seen: (WeatherKind | null)[] = [];
    playNight(PERFECT, 2, (world) => {
      if (world.weather.leg !== 0 && world.weather.stage === 'on' && seen[seen.length - 1] !== world.weather.kind) seen.push(world.weather.kind);
    });
    expect(seen).toHaveLength(2);
    expect(seen[0]).not.toBe(seen[1]);

    const world = newWorld(1);
    Object.assign(world, { phase: 'morning' });
    world.weather.bag = ['ice', 'waves'];
    world.weather.last = 'low';
    startNight(world);
    run(world, 1.3);
    expect(world.weather.kind).toBe('ice');
  });

  it('waits for the course, shows a sign, and then comes', () => {
    const world = newWorld(1, ['waves']);
    startNight(world);
    world.boat.x = PLACES.homeHarbour + 30;
    world.director.arrival = Number.POSITIVE_INFINITY;
    run(world, 20);
    expect(world.weather.stage).toBe('calm');
    expect(world.sea.swell).toBe(1);
    world.boat.x = PLACES.homeHarbour + COURSE.sign;
    expect(types(run(world, 0.1))).toContain('sign');
    expect(world.weather.stage).toBe('sign');
    run(world, SIGN_SECONDS);
    expect(world.weather.stage).toBe('on');
    run(world, 2);
    expect(world.sea.swell).toBeGreaterThan(1.3);
  });

  it.each(WEATHERS)('never strikes anyone off either shore (%s)', (kind) => {
    for (const [x, leg] of [
      [PLACES.homeHarbour - 1, 'out'],
      [PLACES.islandHarbour + 1, 'back'],
    ] as const) {
      const world = newWorld(1, [kind]);
      startNight(world);
      Object.assign(world, { phase: leg });
      world.boat.x = x;
      const events = run(world, 30, () => ({ drive: 0 }));
      expect(types(events)).not.toContain('blow');
      expect(types(events)).not.toContain('bite');
      expect(world.wound.hits).toBe(0);
    }
  });

  it.each(WEATHERS)('never has a shark hunting while it shows, nor in a rescue or a sight (%s)', { timeout: 30_000 }, (kind) => {
    for (let seed = 1; seed <= 6; seed += 1) {
      playNight(
        seed % 2 ? AVERAGE : PERFECT,
        seed,
        (world) => {
          if (world.course.scene === 'sharks') return;
          expect(world.sharks.filter((shark) => hunting(shark.mode))).toHaveLength(0);
        },
        1,
        [kind, kind],
      );
    }
  });
});

describe('a blow from the sea', () => {
  it('takes a life but no blood, and another just after it passes them by', () => {
    const world = raging('high');
    const [first, second] = world.weather.jellies;
    Object.assign(first!, { x: world.boat.x + 1, on: true, spent: false, mode: 'up', time: 0, y: JELLY.top });
    const events = types(run(world, 0.2, () => ({ drive: 1 })));
    expect(events).toContain('blow');
    expect(events).toContain('dark');
    expect(world.wound).toMatchObject({ hits: 1, bled: false });
    Object.assign(second!, { x: world.boat.x + 1, on: true, spent: false, mode: 'up', time: 0, y: JELLY.top });
    expect(types(run(world, GRACE / 4, () => ({ drive: 1 })))).not.toContain('blow');
    expect(world.wound.hits).toBe(1);
  });
});

describe('big waves', () => {
  /** A breaking wave just about to reach them. */
  function breaking(): World {
    const world = raging('waves');
    Object.assign(world.weather.waves[0]!, { x: world.boat.x + 1.5, on: true, age: WAVE.grow, height: WAVE.height, breaking: true, spent: false, face: -1 });
    return world;
  }

  it('hit unless they hop its crest or hold on with the sail down', () => {
    expect(types(run(breaking(), 0.8))).toContain('blow');
    expect(types(run(breaking(), 0.8, () => ({ lower: true })))).not.toContain('blow');
    let hopped = false;
    const world = breaking();
    const events = run(world, 0.8, () => {
      const hop = !hopped;
      hopped = true;
      return { hop };
    });
    expect(types(events)).not.toContain('blow');
  });

  it('only lift them when they do not break', () => {
    const world = breaking();
    world.weather.waves[0]!.breaking = false;
    expect(types(run(world, 0.8))).not.toContain('blow');
  });
});

describe('low tide', () => {
  /** With a reef `ahead` metres on from the boat, and the swell `into` seconds through its breath. */
  function reef(ahead: number, into: number): World {
    const world = raging('low');
    world.weather.time = into;
    step(world);
    Object.assign(world.weather.reefs[0]!, { x: world.boat.x + ahead, on: true, spent: false, off: 0 });
    return world;
  }
  const covered = BREATH.period / 2;

  it('breathes: the rocks stick out as the sea draws back, and are covered as it swells', () => {
    const world = raging('low');
    expect(breathOf(0)).toBe(-1);
    expect(breathOf(covered)).toBe(1);
    expect(tideOf({ ...world.weather, time: 0 })).toBeLessThan(REEF.tip);
    expect(tideOf({ ...world.weather, time: covered })).toBeGreaterThan(REEF.shows);
    world.weather.time = 0;
    expect(coveredFor(world.weather)).toBe(0);
    world.weather.time = covered - 0.5;
    expect(coveredFor(world.weather)).toBeGreaterThan(1.5);
  });

  it('hurts whoever sails onto one while it shows, and nobody while it is covered', () => {
    expect(types(run(reef(3, 0), 0.6, () => ({ drive: 1 })))).toContain('blow');
    const events = types(run(reef(3, covered - 1.5), 1.8, () => ({ drive: 1 })));
    expect(events).not.toContain('blow');
  });

  it('is not cleared by a hop: it is over before the hull has passed', () => {
    let hopped = false;
    const events = run(reef(3, 0), 1.4, () => {
      const hop = !hopped;
      hopped = true;
      return { drive: 1, hop };
    });
    expect(types(events)).toContain('blow');
  });

  it('lets them wait short of it', () => {
    const world = reef(HULL.half + 1.2, 0);
    expect(types(run(world, 2, () => ({ drive: 0 })))).not.toContain('blow');
    expect(world.wound.hits).toBe(0);
  });
});

describe('high tide', () => {
  it('pushes against them, and lifts the water', () => {
    const world = raging('high');
    const from = world.boat.x;
    run(world, 2, () => ({ drive: 1 }));
    expect(world.boat.x - from).toBeLessThan(6);
    expect(world.sea.tide).toBeGreaterThan(0.4);
  });

  it('has jellyfish that light sends down', () => {
    const world = raging('high');
    const jelly = world.weather.jellies[0]!;
    Object.assign(jelly, { x: world.boat.x + 6, on: true, mode: 'up', time: 0, y: JELLY.top, spent: false });
    run(world, 1, () => ({ light: true, aim: { x: jelly.x, y: world.sea.tide - 0.4 } }));
    expect(jelly.mode === 'sink' || jelly.mode === 'down').toBe(true);
    expect(dangers(world.weather, world.boat, 3.3).some((danger) => danger.id === 'jelly0')).toBe(false);
  });

  it('has columns that sting at the bow and can be waited out', () => {
    const world = raging('high');
    const jelly = world.weather.jellies[0]!;
    // Ahead of the bow, and about to sink.
    Object.assign(jelly, { x: world.boat.x + HULL.half + 1.5, on: true, mode: 'up', time: JELLY.stay - 0.2, y: JELLY.top, spent: false });
    expect(types(run(world, 1.6, () => ({ drive: 0 })))).not.toContain('blow');
    expect(jelly.y).toBeLessThan(JELLY.stings);
    expect(types(run(world, 1.4, () => ({ drive: 1 })))).not.toContain('blow');
  });
});

describe('ice', () => {
  const orca = (x: number, spot = x) => (world: World) => Object.assign(world.weather.orca, { mode: 'warn', time: 0, x, spot });

  it('has an orca that a boat keeping its speed leaves behind', () => {
    const world = raging('ice');
    orca(world.boat.x)(world);
    expect(types(run(world, 2.2, () => ({ drive: 1 })))).not.toContain('bite');
  });

  it('is bitten by the orca standing still, hop or no hop', () => {
    const world = raging('ice');
    orca(world.boat.x)(world);
    expect(types(run(world, 2.2, (at) => ({ hop: at.weather.orca.mode === 'breach' })))).toContain('bite');
  });

  it('drives the orca off with light on its shadow', () => {
    const world = raging('ice');
    Object.assign(world.weather.orca, { mode: 'stalk', time: 0, spot: 60, x: world.boat.x + 3, y: -2.3 });
    run(world, 0.9, () => ({ light: true, aim: { x: world.weather.orca.x, y: -0.3 } }));
    expect(world.weather.orca.mode).toBe('dive');
  });
});

describe('a hurricane', () => {
  it('lets them pass under a lifted waterspout, and strikes one touching down', () => {
    for (const [time, hurt] of [
      [SPOUT.down + 0.4, false],
      [0.2, true],
    ] as const) {
      const world = raging('hurricane');
      Object.assign(world.weather.spout, { x: world.boat.x + 1.2, on: true, time, lift: time > SPOUT.down ? 1 : 0, spent: false, off: 0 });
      expect(types(run(world, 0.6, () => ({ drive: 1 }))).includes('blow')).toBe(hurt);
    }
  });

  /** On the way home, the squid beneath them. */
  const squid = (): World => raging('hurricane', 'back');

  it('has arms that light burns back, then an eye that light sends away', () => {
    const world = squid();
    const events = run(world, 24, (at) => {
      at.lantern.charge = 4;
      return { light: true };
    });
    expect(types(events)).not.toContain('blow');
    expect(['leave', 'gone']).toContain(world.weather.squid.mode);
  });

  it('slaps whoever does not light an arm, hop or no hop', () => {
    const world = squid();
    const events = types(run(world, SQUID.arrives + SQUID.deep + SQUID.rise + SQUID.slap + 0.2, (at) => ({ hop: at.weather.squid.arms.some((arm) => arm.mode === 'slap') })));
    expect(events).toContain('blow');
  });

  it('sends no arm while the lantern is out, and takes back one that was rising', () => {
    const world = squid();
    run(world, SQUID.arrives + SQUID.deep + 0.4);
    expect(world.weather.squid.arms.some((arm) => arm.mode === 'rise')).toBe(true);
    // Her paper lantern, which would relight it, has already had its turn.
    world.paper.mode = 'caught';
    world.lantern.dark = 4;
    const events = types(run(world, 3.9));
    expect(events).not.toContain('blow');
    expect(world.weather.squid.arms.every((arm) => arm.mode === 'off' || arm.mode === 'back')).toBe(true);
  });
});

describe('the paper lantern', () => {
  it('comes from home when theirs goes out at sea, once a trip, and relights it', () => {
    const world = newWorld(1, ['waves']);
    startNight(world);
    world.boat.x = PLACES.homeHarbour + 30;
    world.director.arrival = Number.POSITIVE_INFINITY;
    world.lantern.dark = 8;
    const events = types(run(world, PAPER.delay + 4));
    expect(events).toContain('sent');
    expect(events).toContain('relit');
    expect(world.lantern.dark).toBe(0);
    world.lantern.dark = 8;
    expect(types(run(world, 3))).not.toContain('sent');
  });
});

describe('at home in a high tide', () => {
  it('the mother takes the asado in, goes indoors, and there is no fire', () => {
    const world = raging('high');
    const look = newLook();
    const random = seeded(4);
    for (let i = 0; i < 120 * 25; i += 1) {
      step(world);
      stepLook(look, world, { view: { width: 1440, height: 900, bottom: 650 }, playing: true, invited: false }, STEP, random);
    }
    expect(look.mum.asadoIn).toBe(true);
    expect(look.mum.indoor).toBeCloseTo(KITCHEN_METRES, 1);
    expect(look.home.fire.x).toBeLessThan(0.05);
    expect(look.home.asado.x).toBeLessThan(0.05);
    expect(look.home.attic.x).toBeGreaterThan(0.9);
    // Indoors, she keeps the shutters closed.
    expect(look.home.hatch.x).toBeLessThan(0.05);
  });
});
