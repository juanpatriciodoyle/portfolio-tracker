/** The five weathers: how they come, what each brings and what answers it. */
import { describe, expect, it } from 'vitest';
import { DIVE, snagAt } from '../diver';
import { LIGHT } from '../light';
import { newLook, stepLook } from '../look';
import { KITCHEN_METRES } from '../mother';
import { PAPER } from '../paper';
import { GRACE, startNight, stepWorld } from '../step';
import { JELLY } from '../threats/jelly';
import { SPOUT } from '../threats/spout';
import { SQUID } from '../threats/squid';
import { WAVE } from '../threats/wave';
import { CALM_SECONDS, dangers, drawWeather, newWeather, SIGN_SECONDS, WEATHERS, type WeatherKind } from '../weather';
import { newWorld, NO_INPUT, PLACES, STEP, type Input, type SeaEvent, type World } from '../world';
import { AVERAGE, PERFECT, playNight, seeded } from './players';

const dice = seeded(5);

/** Out at sea with that weather raging, and nothing else on its way. */
function raging(kind: WeatherKind, x = 45): World {
  const world = newWorld(1, [kind]);
  startNight(world);
  world.boat.x = x;
  step(world);
  world.weather.time = CALM_SECONDS;
  step(world);
  world.weather.time = SIGN_SECONDS;
  step(world);
  world.weather.strength = 1;
  world.director.arrival = Number.POSITIVE_INFINITY;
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

  it('is different out and home, and the next trip carries on from the same bag', () => {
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

  it('begins calm, shows a sign, and then comes', () => {
    const world = newWorld(1, ['waves']);
    startNight(world);
    world.boat.x = 30;
    world.director.arrival = Number.POSITIVE_INFINITY;
    run(world, CALM_SECONDS - 0.2);
    expect(world.weather.stage).toBe('calm');
    expect(world.sea.swell).toBe(1);
    expect(types(run(world, 0.4))).toContain('sign');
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
      Object.assign(world.weather, { time: CALM_SECONDS });
      const events = run(world, 30, () => ({ drive: 0 }));
      expect(types(events)).not.toContain('blow');
      expect(types(events)).not.toContain('bite');
      expect(world.wound.hits).toBe(0);
    }
  });

  it.each(WEATHERS)('keeps to one shark at most, and none under the ice (%s)', (kind) => {
    for (let seed = 1; seed <= 6; seed += 1) {
      playNight(
        seed % 2 ? AVERAGE : PERFECT,
        seed,
        (world) => {
          if (world.weather.leg === 0 || world.weather.stage === 'calm') return;
          const boats = world.sharks.filter((shark) => shark.prey === 'boat' && shark.mode !== 'gone' && shark.mode !== 'flee' && shark.mode !== 'bite');
          expect(boats.length).toBeLessThanOrEqual(kind === 'ice' ? 0 : 1);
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
    world.weather.next = 99;
    Object.assign(world.weather.logs[0]!, { x: world.boat.x + 0.05, on: true, spent: false });
    const events = types(run(world, 0.2, () => ({ drive: 1 })));
    expect(events).toContain('blow');
    expect(events).toContain('dark');
    expect(world.wound).toMatchObject({ hits: 1, bled: false });
    Object.assign(world.weather.logs[1]!, { x: world.boat.x + 0.3, on: true, spent: false });
    expect(types(run(world, GRACE / 4, () => ({ drive: 1 })))).not.toContain('blow');
    expect(world.wound.hits).toBe(1);
  });
});

describe('big waves', () => {
  /** A breaking wave just about to reach them. */
  function breaking(): World {
    const world = raging('waves');
    world.weather.next = 99;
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
  /** Held on the chain, below the water. */
  function diving(): World {
    const world = raging('low');
    world.weather.reefs.forEach((reef) => Object.assign(reef, { spent: true }));
    world.weather.wreck.x = world.boat.x + 0.05;
    const events = types(run(world, 0.4, () => ({ drive: 1 })));
    expect(events).toContain('chain');
    run(world, DIVE.gear + DIVE.over + 0.1);
    expect(world.dive.stage).toBe('swim');
    return world;
  }

  it('lays reefs that hurt unless hopped, or crept over', () => {
    for (const [input, hurt] of [
      [{ drive: 1 }, true],
      [{ drive: 1, lower: true }, false],
    ] as const) {
      const world = raging('low');
      world.boat.vx = input.lower ? 1.1 : 3.3;
      Object.assign(world.weather.reefs[0]!, { x: world.boat.x + 0.4, on: true, spent: false });
      expect(types(run(world, 0.5, () => input)).includes('blow')).toBe(hurt);
    }
  });

  it('holds the boat on the chain until he has gone down and freed it', () => {
    const world = diving();
    const held = world.boat.x;
    const snag = snagAt(world.weather.wreck, world.dive.way);
    world.sharks.forEach((shark) => (shark.mode = 'gone'));
    world.dive.prowl = 99;
    const events: SeaEvent[] = [];
    while (!types(events).includes('surface') && world.time < 60) {
      expect(world.boat.x).toBe(held);
      events.push(...step(world, { target: snag.x, aim: snag }));
    }
    expect(types(events)).toContain('freed');
    expect(world.dive.stage).toBe('none');
    expect(world.weather.wreck.freed).toBe(true);
    run(world, 1, () => ({ drive: 1 }));
    expect(world.boat.x).toBeGreaterThan(held + 1);
  });

  it('costs a life when his air runs out, and the girls pull him up', () => {
    const world = diving();
    world.dive.prowl = 99;
    world.dive.air = 0.5;
    const events = types(run(world, 3.5));
    expect(events).toContain('blow');
    expect(events).toContain('surface');
    expect(world.wound.hits).toBe(1);
  });

  it('sends a shark down after him, which the torch drives off', () => {
    const world = diving();
    run(world, DIVE.prowl + 0.1);
    const shark = world.sharks.find((each) => each.prey === 'diver')!;
    expect(shark.mode).toBe('approach');
    const events = types(run(world, 6, () => ({ light: true })));
    expect(events).toContain('repel');
    expect(events).not.toContain('bite');
  });

  it('has a torch that lasts three times as long as the lantern', () => {
    const world = diving();
    world.dive.prowl = 99;
    run(world, LIGHT.full * 2, () => ({ light: true }));
    expect(world.lantern.shining).toBe(true);
    run(world, LIGHT.full + 0.3, () => ({ light: true }));
    expect(world.lantern.shining).toBe(false);
  });

  it('keeps him between the surface and the bed, and on the girls’ rope', () => {
    const world = diving();
    world.dive.prowl = 99;
    run(world, 5, () => ({ drive: 1, lower: true }));
    expect(world.dive.x - world.boat.x).toBeLessThanOrEqual(DIVE.tether + 1e-6);
    expect(world.dive.y).toBeGreaterThanOrEqual(DIVE.floor);
    run(world, 5, () => ({ rise: true }));
    expect(world.dive.y).toBeLessThanOrEqual(world.sea.tide - DIVE.shallow + 1e-6);
  });
});

describe('high tide', () => {
  it('pushes against them, and lifts the water', () => {
    const world = raging('high');
    world.weather.next = 99;
    const from = world.boat.x;
    run(world, 2, () => ({ drive: 1 }));
    expect(world.boat.x - from).toBeLessThan(6);
    expect(world.sea.tide).toBeGreaterThan(0.4);
  });

  it('has jellyfish that light sends down', () => {
    const world = raging('high');
    world.weather.next = 99;
    const jelly = world.weather.jellies[0]!;
    Object.assign(jelly, { x: world.boat.x + 4, on: true, mode: 'up', time: 0, y: JELLY.top, spent: false });
    run(world, 1, () => ({ light: true, aim: { x: jelly.x, y: world.sea.tide - 0.4 } }));
    expect(jelly.mode === 'sink' || jelly.mode === 'down').toBe(true);
    expect(dangers(world.weather, world.boat, 3.3).some((danger) => danger.id === 'jelly0')).toBe(false);
  });
});

describe('ice', () => {
  it('has an orca that a boat keeping its speed leaves behind', () => {
    const world = raging('ice');
    world.weather.next = 99;
    Object.assign(world.weather.orca, { mode: 'warn', time: 0, x: world.boat.x, spot: world.boat.x });
    const events = types(run(world, 2.2, () => ({ drive: 1 })));
    expect(events).not.toContain('bite');
  });

  it('is bitten by the orca standing still', () => {
    const world = raging('ice');
    world.weather.next = 99;
    Object.assign(world.weather.orca, { mode: 'warn', time: 0, x: world.boat.x, spot: world.boat.x });
    expect(types(run(world, 2.2))).toContain('bite');
  });

  it('drives the orca off with light on its shadow', () => {
    const world = raging('ice');
    world.weather.next = 99;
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
      world.weather.next = 99;
      Object.assign(world.weather.spout, { x: world.boat.x + 1.2, on: true, time, lift: time > SPOUT.down ? 1 : 0, spent: false, off: 0 });
      expect(types(run(world, 0.6, () => ({ drive: 1 }))).includes('blow')).toBe(hurt);
    }
  });

  /** On the way home, the squid beneath them. */
  function squid(): World {
    const world = raging('hurricane', 90);
    Object.assign(world, { phase: 'back' });
    world.weather.leg = -1;
    return world;
  }

  it('has arms that light burns back, then an eye that light sends away', () => {
    const world = squid();
    const events = run(world, 24, (at) => {
      at.lantern.charge = 4;
      return { light: true };
    });
    expect(types(events)).not.toContain('blow');
    expect(['leave', 'gone']).toContain(world.weather.squid.mode);
  });

  it('slaps at whoever neither lights an arm nor hops it', () => {
    const world = squid();
    const events = types(run(world, SQUID.arrives + SQUID.deep + SQUID.rise + SQUID.slap + 0.2));
    expect(events).toContain('blow');
  });
});

describe('the paper lantern', () => {
  it('comes from home when theirs goes out at sea, once a trip, and relights it', () => {
    const world = newWorld(1, ['waves']);
    startNight(world);
    world.boat.x = 40;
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
    world.weather.next = 99;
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
  });
});
