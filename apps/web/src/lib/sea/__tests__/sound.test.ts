/** What should be heard: the layers, the tunes and the short sounds, as the world stands. */
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Lock } from '../locks/lock';
import { notesBetween, secondsPerBeat, TUNES } from '../score';
import { DANCE_ON, LAYERS, SHORE, SILENCE, soundsFor, soundscape, type LayerName } from '../sound';
import { WEATHERS, type WeatherKind } from '../weather';
import { newWorld, PLACES, type SeaEvent, type SeaEventType, type World } from '../world';
import { AVERAGE, playNight } from './players';

/** The candles alight, set by a test: how the lock keeps them is its own business. */
const candles = vi.hoisted(() => ({ alight: null as number[] | null }));
vi.mock('../locks/lock', async (original) => {
  const real = await original<typeof import('../locks/lock')>();
  return {
    ...real,
    piecesOf: (lock: Lock) => candles.alight?.length ?? real.piecesOf(lock),
    workingOf: (lock: Lock, piece: number) => (candles.alight ? candles.alight[piece]! : real.workingOf(lock, piece)),
  };
});
afterEach(() => (candles.alight = null));

/** A world in that phase with the boat at `x`. */
function at(phase: World['phase'], x: number, change: (world: World) => void = () => {}): World {
  const world = newWorld(1);
  world.phase = phase;
  world.boat.x = x;
  change(world);
  return world;
}

/** That weather raging on that crossing. */
const weathered = (kind: WeatherKind, leg: 1 | -1, strength = 1) => (world: World) => {
  Object.assign(world.weather, { kind, leg, stage: 'on', strength });
};

/** Far from both shores. */
const OPEN = PLACES.homeHarbour + 60;
const OF_THE_WEATHER = ['rollers', 'trickle', 'wind', 'creak', 'rain'] as const;
const heard = (world: World) => OF_THE_WEATHER.filter((layer) => soundscape(world)[layer] > 0);

describe('the soundscape', () => {
  it('is silent before the family sets out', () => {
    expect(soundscape(newWorld(1))).toEqual(SILENCE);
  });

  it('has the water, the crickets, the fire and the milonga as they leave home', () => {
    const scape = soundscape(at('out', PLACES.mooring));
    expect(scape.water).toBeGreaterThan(0);
    expect(scape.crickets).toBeGreaterThan(0.9);
    expect(scape.fire).toBeGreaterThan(0.9);
    expect(heard(at('out', PLACES.mooring))).toEqual([]);
    expect(scape.music).toBe('calm');
  });

  it('leaves the shore behind out at sea, and the water keeps up with the boat', () => {
    const still = soundscape(at('out', OPEN));
    const sailing = soundscape(at('out', OPEN, (world) => (world.boat.vx = 3.3)));
    expect(still.crickets).toBe(0);
    expect(still.fire).toBe(0);
    expect(sailing.water).toBeGreaterThan(still.water);
  });

  it.each([
    ['waves', ['rollers']],
    ['low', ['trickle']],
    ['high', []],
    ['ice', ['wind', 'creak']],
    ['hurricane', ['wind', 'rain']],
  ] as const)('sounds %s only while it shows', (kind, layers) => {
    expect(heard(at('out', OPEN, weathered(kind, 1)))).toEqual(layers);
    expect(heard(at('out', OPEN, weathered(kind, 1, 0)))).toEqual([]);
    // Once the crossing is over its strength has gone, though its name stays.
    expect(heard(at('lamp', PLACES.dock, weathered(kind, 1, 0)))).toEqual([]);
    for (const layer of layers) expect(soundscape(at('out', OPEN, weathered(kind, 1, 0.35)))[layer]).toBeLessThan(soundscape(at('out', OPEN, weathered(kind, 1)))[layer]);
  });

  it('trickles most while a low tide draws back', () => {
    const drawn = soundscape(at('out', OPEN, weathered('low', 1))).trickle;
    const covered = soundscape(at('out', OPEN, (world) => (weathered('low', 1)(world), (world.weather.time = 3.5)))).trickle;
    expect(drawn).toBeGreaterThan(covered);
    expect(covered).toBeGreaterThan(0);
  });

  it('hears a high tide on the hull, and less of the water in the air, on the ice and indoors', () => {
    const calm = soundscape(at('out', OPEN)).water;
    expect(soundscape(at('out', OPEN, weathered('high', 1))).water).toBeGreaterThan(calm);
    expect(soundscape(at('out', OPEN, weathered('ice', 1))).water).toBeLessThan(calm / 2);
    expect(soundscape(at('out', OPEN, (world) => (world.boat.air = 1))).water).toBeLessThan(calm / 2);
    const outside = soundscape(at('lamp', PLACES.dock)).water;
    expect(soundscape(at('lamp', PLACES.dock, (world) => (world.tower.climb = 1))).water).toBeLessThan(outside / 2);
  });

  it('lets the milonga go when the weather comes', () => {
    const stage = (stage: World['weather']['stage']) => soundscape(at('out', OPEN, (world) => Object.assign(world.weather, { kind: 'waves', leg: 1, stage }))).music;
    expect(stage('calm')).toBe('calm');
    expect(stage('sign')).toBe('none');
    expect(stage('on')).toBe('none');
  });

  it('strikes up the taquirari as home comes into sight, unless the squid has them', () => {
    const near = PLACES.homeHarbour + SHORE.sight;
    expect(soundscape(at('back', near, weathered('waves', -1))).music).toBe('home');
    expect(soundscape(at('back', near + 1, weathered('waves', -1))).music).toBe('none');
    // Seen once, it is not lost by drifting back.
    const drifted = at('back', near + 5, (world) => (weathered('waves', -1)(world), Object.assign(world.course, { leg: -1, far: PLACES.islandHarbour - near })));
    expect(soundscape(drifted).music).toBe('home');
    expect(soundscape(at('back', near, (world) => (weathered('hurricane', -1)(world), (world.weather.squid.mode = 'arms')))).music).toBe('none');
    // On the way out home is behind them.
    expect(soundscape(at('out', near)).music).toBe('calm');
  });

  it('plays it on through the dawn and a while into the morning', () => {
    expect(soundscape(at('dawn', PLACES.mooring)).music).toBe('home');
    expect(soundscape(at('morning', PLACES.mooring)).music).toBe('home');
    expect(soundscape(at('morning', PLACES.mooring, (world) => (world.since = DANCE_ON + 1))).music).toBe('none');
    for (const phase of ['lamp', 'boarding', 'washing', 'ashore'] as const) expect(soundscape(at(phase, OPEN)).music).toBe('none');
  });

  it.each(WEATHERS)('keeps every level from 0 to 1 over a whole trip (%s)', (kind) => {
    const wrong: string[] = [];
    const tunes = new Set<string>();
    playNight(
      AVERAGE,
      3,
      (world) => {
        const scape = soundscape(world);
        for (const layer of LAYERS as readonly LayerName[]) if (!(scape[layer] >= 0 && scape[layer] <= 1)) wrong.push(`${layer} ${scape[layer]} at ${world.time}`);
        tunes.add(scape.music);
        if (scape.music === 'calm' && world.weather.leg !== 0 && world.weather.stage !== 'calm') wrong.push(`the milonga in weather at ${world.time}`);
      },
      1,
      [kind, kind],
    );
    expect(wrong).toEqual([]);
    expect(tunes).toContain('calm');
  });
});

describe('the short sounds', () => {
  const event = (type: SeaEventType): SeaEvent => ({ type, x: 0, y: 0 });
  const answer = (type: SeaEventType, world = newWorld(1)) => soundsFor([event(type)], world);

  it('answers what happens, in order', () => {
    expect(soundsFor([event('leap'), event('bite'), event('dark')], newWorld(1))).toEqual([{ cue: 'leap' }, { cue: 'bite' }, { cue: 'dark' }]);
    expect(answer('open')).toEqual([{ cue: 'solved' }]);
  });

  it.each(['perfect', 'rescued', 'bark', 'shield', 'whale', 'ghost', 'meteors'] as const)('has a sound for %s', (type) => {
    expect(answer(type)).toEqual([{ cue: type }]);
  });

  it('has none for nothing, nor for an event it does not know', () => {
    expect(soundsFor([], newWorld(1))).toEqual([]);
    expect(answer('rumour' as SeaEventType)).toEqual([]);
    expect(answer('toString' as SeaEventType)).toEqual([]);
  });

  const before = (kind: Lock['kind']) => at('lamp', PLACES.dock, (world) => (world.tower.lock = { kind } as Lock));

  it('taps wood at the shutters and ticks brass at the gears', () => {
    expect(answer('turn', before('shutters'))).toEqual([{ cue: 'wood' }]);
    expect(answer('turn', before('gears'))).toEqual([{ cue: 'brass' }]);
  });

  it('says how many candles are alight', () => {
    candles.alight = [1, 1, 0, 1, 0];
    expect(answer('turn', before('candles'))).toEqual([{ cue: 'candle', n: 3 }]);
    candles.alight = [0, 0];
    expect(answer('turn', before('candles'))).toEqual([{ cue: 'candle', n: 0 }]);
  });

  it('still answers the turn that opened the lock, and then chimes', () => {
    const open = at('lamp', PLACES.dock);
    expect(soundsFor([event('turn'), event('open')], open)).toEqual([{ cue: 'last' }, { cue: 'solved' }]);
  });
});

describe('the tunes', () => {
  it.each(Object.entries(TUNES))('writes %s within its bars', (_, tune) => {
    expect(tune.beats % 2).toBe(0);
    expect(tune.notes.length).toBeGreaterThan(0);
    for (const note of tune.notes) {
      expect(note.beat).toBeGreaterThanOrEqual(0);
      expect(note.length).toBeGreaterThan(0);
      expect(note.beat + note.length).toBeLessThanOrEqual(tune.beats);
      expect(note.loud).toBeGreaterThan(0);
      expect(note.loud).toBeLessThanOrEqual(1);
      expect(note.pitch).toBeGreaterThan(20);
      expect(note.pitch).toBeLessThan(100);
    }
    expect(tune.notes.map((note) => note.beat)).toEqual(tune.notes.map((note) => note.beat).sort((a, b) => a - b));
  });

  it('keeps the milonga slow and the taquirari lively', () => {
    expect(TUNES.calm.tempo).toBeLessThan(80);
    expect(TUNES.home.tempo).toBeGreaterThan(100);
    expect(secondsPerBeat(TUNES.home)).toBeCloseTo(60 / TUNES.home.tempo);
  });

  it('hands out each note once, however the span is cut, round after round', () => {
    const tune = TUNES.home;
    const whole = notesBetween(tune, 0, tune.beats * 2);
    expect(whole).toHaveLength(tune.notes.length * 2);
    const pieces = [];
    for (let from = 0; from < tune.beats * 2; from += 0.37) pieces.push(...notesBetween(tune, from, Math.min(tune.beats * 2, from + 0.37)));
    expect(pieces).toEqual(whole);
    expect(notesBetween(tune, tune.beats, tune.beats * 2).map(({ note }) => note)).toEqual(tune.notes);
  });

  it('gives nothing for an empty span, and starts at the top before the beginning', () => {
    expect(notesBetween(TUNES.calm, 5, 5)).toEqual([]);
    expect(notesBetween(TUNES.calm, 6, 5)).toEqual([]);
    expect(notesBetween(TUNES.calm, -3, 0.1)).toEqual(notesBetween(TUNES.calm, 0, 0.1));
  });
});
