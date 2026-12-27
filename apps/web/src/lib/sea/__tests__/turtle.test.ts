/**
 * The turtle come home with them: in to the water's edge, her head up for what she is given, and up the sand to the fire.
 */
import { describe, expect, it } from 'vitest';
import { newCreatureLook, stepCreatureLook } from '../creatureLook';
import { homeHeight } from '../ground';
import { ASHORE, type Landing } from '../rescue';
import { stillSea } from '../water';
import { newWorld, PLACES, STEP, type World } from '../world';

/** A trip won with her beside them, the boat at its mooring. */
function homeWithHer(): World {
  const world = newWorld(1);
  Object.assign(world, { phase: 'morning' });
  Object.assign(world.boat, { x: PLACES.mooring, facing: -1 });
  Object.assign(world.rescue, { who: 'turtle', state: 'saved', x: 80 });
  world.aboard.turtle = true;
  return world;
}

/** Her look, run for a while at a time, holding the most she has moved in one step while she could be seen. */
function film(world: World) {
  const look = newCreatureLook();
  const sea = stillSea();
  const floating = { y: 0, tilt: 0, yaw: Math.PI, roll: 0 };
  const most = { x: 0, y: 0, z: 0, yaw: 0, head: 0 };
  return {
    turtle: look.turtle,
    most,
    run(landing: Landing, seconds: number, playing = true) {
      const { turtle } = look;
      for (let i = 0; i < seconds / STEP; i += 1) {
        const before = { x: turtle.x, y: turtle.y, z: turtle.z, yaw: turtle.yaw.x, head: turtle.head.x, alpha: turtle.alpha.x };
        world.time += STEP;
        stepCreatureLook(look, world, playing, floating, sea, STEP, landing);
        if (before.alpha < 0.05 && turtle.alpha.x < 0.05) continue;
        most.x = Math.max(most.x, Math.abs(turtle.x - before.x));
        most.y = Math.max(most.y, Math.abs(turtle.y - before.y));
        most.z = Math.max(most.z, Math.abs(turtle.z - before.z));
        most.yaw = Math.max(most.yaw, Math.abs(turtle.yaw.x - before.yaw));
        most.head = Math.max(most.head, Math.abs(turtle.head.x - before.head));
      }
    },
  };
}

/** Far less in one step than would be seen as a jump. */
function smoothly({ most }: ReturnType<typeof film>): void {
  expect(most.x).toBeLessThan(0.03);
  expect(most.y).toBeLessThan(0.03);
  expect(most.z).toBeLessThan(0.03);
  expect(most.yaw).toBeLessThan(0.1);
  expect(most.head).toBeLessThan(0.1);
}

/** Beside them for long enough to be all there. */
function arriving(world = homeWithHer()) {
  const camera = film(world);
  camera.run('sea', 3);
  // Only what she does from here on counts.
  Object.assign(camera.most, { x: 0, y: 0, z: 0, yaw: 0, head: 0 });
  return camera;
}

function expectAt(turtle: { x: number; z: number }, place: { x: number; z: number }): void {
  expect(turtle.x).toBeCloseTo(place.x, 2);
  expect(turtle.z).toBeCloseTo(place.z, 2);
}

describe('the turtle comes home with them', () => {
  it('swims to the edge, is fed, and crawls up to the fire, never jumping', () => {
    const camera = arriving();
    const { turtle } = camera;
    expect(turtle.head.x).toBeCloseTo(0, 2);

    camera.run('edge', 12);
    expectAt(turtle, ASHORE.edge);
    expect(turtle.head.x).toBeCloseTo(0, 2);

    camera.run('fed', 2);
    expectAt(turtle, ASHORE.edge);
    expect(turtle.head.x).toBeCloseTo(1, 1);

    camera.run('fire', 15);
    expectAt(turtle, ASHORE.fire);
    expect(turtle.head.x).toBeCloseTo(0, 2);
    expect(turtle.alpha.x).toBeCloseTo(1, 2);
    expect(turtle.y).toBeGreaterThan(homeHeight(turtle.x, turtle.z));
    smoothly(camera);
  });

  it('goes by the edge however soon she is called to the fire', () => {
    const camera = arriving();
    let passed = false;
    for (let i = 0; i < 400; i += 1) {
      camera.run('fire', 0.05);
      passed ||= Math.hypot(camera.turtle.x - ASHORE.edge.x, camera.turtle.z - ASHORE.edge.z) < 0.1;
    }
    expect(passed).toBe(true);
    expectAt(camera.turtle, ASHORE.fire);
    smoothly(camera);
  });

  it('stays by the fire, resting, whatever comes after', () => {
    const camera = arriving();
    camera.run('fire', 25);
    const beat = camera.turtle.swim;
    camera.run('sea', 3, false);
    camera.run('edge', 3);
    expectAt(camera.turtle, ASHORE.fire);
    expect(camera.turtle.alpha.x).toBeCloseTo(1, 2);
    expect(camera.turtle.swim).toBeCloseTo(beat, 5);
    smoothly(camera);
  });

  it('never comes ashore once she has swum off', () => {
    const world = homeWithHer();
    world.aboard.turtle = false;
    const camera = film(world);
    for (const landing of ['edge', 'fed', 'fire'] as const) camera.run(landing, 4);
    expect(camera.turtle.bound).toBe('sea');
    expect(camera.turtle.alpha.x).toBeCloseTo(0, 2);
    expect(camera.turtle.head.x).toBeCloseTo(0, 2);
  });

  it('is gone on another trip without being moved while she can be seen', () => {
    for (const next of [(world: World) => Object.assign(world, newWorld(1)), (world: World) => (world.aboard.turtle = false)]) {
      const world = homeWithHer();
      const camera = arriving(world);
      camera.run('fire', 25);
      next(world);
      camera.run('sea', 3);
      expect(camera.turtle.alpha.x).toBeCloseTo(0, 2);
      smoothly(camera);
    }
  });
});
