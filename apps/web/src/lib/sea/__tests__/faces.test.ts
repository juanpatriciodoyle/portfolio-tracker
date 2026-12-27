/** Faces, and the asado: what is shown of each follows from plain numbers. */
import { describe, expect, it } from 'vitest';
import { newLook, roastOf, stepLook } from '../look';
import { blinkAt, express, headTurn, MOODS, newFigure, type Mood } from '../rig';
import { newWorld, PLACES, STEP, type Phase } from '../world';
import { seeded } from './players';

describe('a face', () => {
  it('settles into each mood, and keeps the eyes within the socket', () => {
    for (const mood of Object.keys(MOODS) as Mood[]) {
      const figure = newFigure();
      for (let i = 0; i < 360; i += 1) express(figure, mood, { x: 4, y: -4 }, STEP);
      for (const [trait, value] of Object.entries(MOODS[mood])) expect(figure.face[trait as keyof typeof MOODS.calm].x).toBeCloseTo(value, 2);
      expect(figure.face.gazeX.x).toBeCloseTo(1, 2);
      expect(figure.face.gazeY.x).toBeCloseTo(-1, 2);
    }
  });

  it('blinks briefly, never in one jump, and not everyone at once', () => {
    let shut = 0;
    let together = 0;
    for (let frame = 1; frame < 60 * 60; frame += 1) {
      const [now, before] = [blinkAt(frame / 60, 0), blinkAt((frame - 1) / 60, 0)];
      expect(now).toBeGreaterThanOrEqual(0);
      expect(now).toBeLessThanOrEqual(1);
      expect(Math.abs(now - before)).toBeLessThan(0.25);
      if (now > 0.5) shut += 1;
      if (now > 0.5 && blinkAt(frame / 60, 1) > 0.5) together += 1;
    }
    expect(shut).toBeGreaterThan(60);
    expect(shut).toBeLessThan(60 * 5);
    expect(together).toBeLessThan(shut / 3);
  });

  it('is turned towards us whichever way he stands, and left alone with his back to us', () => {
    // Forward is (cos, -sin) over x and z, and we stand towards +z.
    for (const yaw of [0, Math.PI]) expect(-Math.sin(yaw + headTurn(yaw))).toBeGreaterThan(0.5);
    expect(headTurn(Math.PI / 2)).toBeCloseTo(0);
  });
});

describe('the asado', () => {
  const at = (phase: Phase, x: number) => {
    const world = newWorld(1);
    world.phase = phase;
    world.boat.x = x;
    return roastOf(world);
  };

  it('cooks from raw as they leave to done as they get home', () => {
    const night = [at('moored', PLACES.mooring), at('out', 60), at('out', 150), at('lamp', PLACES.pier), at('back', 150), at('back', 60), at('dawn', PLACES.mooring)];
    expect(night).toEqual([...night].sort((a, b) => a - b));
    expect(night[0]).toBeLessThan(0.2);
    expect(night.at(-1)).toBe(1);
  });

  it('is turned once in the night, when the bone side is done, whatever she was at', () => {
    const world = newWorld(1);
    const look = newLook();
    const random = seeded(3);
    const scene = { view: { width: 1440, height: 900, bottom: 650 }, playing: false, invited: false };
    const minute = () => {
      for (let i = 0; i < 60 / STEP; i += 1) stepLook(look, world, scene, STEP, random);
    };
    minute();
    expect(look.home.turn.x).toBeCloseTo(0, 2);
    // Well on the way home, past the moment she cheers the lamp.
    Object.assign(world, { phase: 'back', since: 30 });
    world.boat.x = 40;
    look.mum.chore = 'washing';
    minute();
    expect(look.home.turn.x).toBeCloseTo(Math.PI, 2);
    minute();
    expect(look.home.turn.x).toBeCloseTo(Math.PI, 2);
  });
});
