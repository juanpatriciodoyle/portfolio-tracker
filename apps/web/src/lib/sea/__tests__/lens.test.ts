/** When the lens leaves only what is to be solved sharp. */
import { describe, expect, it } from 'vitest';
import { newLock } from '../locks/lock';
import { newLook, stepLook } from '../look';
import { capture, newPose } from '../pose';
import { newWorld, STEP } from '../world';
import { seeded } from './players';

describe('the soft focus round a puzzle', () => {
  const view = { width: 1440, height: 900, bottom: 650 };
  const world = newWorld(1);
  const look = newLook();
  const random = seeded(5);
  const pose = newPose();
  let playing = true;
  /** Seconds of the look, and the furthest the focus moved in one frame of them. */
  const pass = (seconds: number): number => {
    let most = 0;
    for (let i = 0; i < seconds / STEP; i += 1) {
      const before = pose.soft;
      stepLook(look, world, { view, playing, invited: false }, STEP, random);
      capture(world, look, view, 0, pose);
      most = Math.max(most, Math.abs(pose.soft - before));
    }
    return most;
  };

  it('comes in as a lock is put before him, goes as he leaves, and never in one jump', () => {
    pass(1);
    expect(pose.soft).toBe(0);
    Object.assign(world, { phase: 'lamp', since: 30 });
    world.tower.lock = newLock(0, seeded(2));
    expect(pass(4)).toBeLessThan(0.1);
    expect(pose.soft).toBeCloseTo(1, 2);
    playing = false;
    expect(pass(4)).toBeLessThan(0.1);
    expect(pose.soft).toBeCloseTo(0, 2);
  });
});
