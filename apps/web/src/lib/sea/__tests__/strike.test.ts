/** The shark beside the boat, in whole trips played through the drawn picture: it never passes through the hull. */
import { describe, expect, it } from 'vitest';
import type { View } from '../camera';
import { insideHull, worldToBoat } from '../hull';
import { newLook, settle, stepLook } from '../look';
import { capture, newPose, type Pose } from '../pose';
import { gripOf, SHARK_BODY, sharkPoint } from '../strike';
import { groundAt, STEP, type World } from '../world';
import { AVERAGE, GOOD, ON_CI, PERFECT, playNight, RUSHER, seeded, type Skill } from './players';

const VIEW: View = { width: 1440, height: 900, bottom: 650 };

/** Plays a trip and shows each drawn frame, 60 to a second. */
function watch(skill: Skill, seed: number, frame: (pose: Pose, world: World) => void) {
  const look = newLook();
  const random = seeded(9);
  const pose = newPose();
  let steps = 0;
  playNight(skill, seed, (world) => {
    if (steps === 0) settle(look, world, { view: VIEW, playing: true, invited: false }, STEP, random);
    stepLook(look, world, { view: VIEW, playing: true, invited: false }, STEP, random);
    steps += 1;
    if (steps % 2 === 0) frame(capture(world, look, VIEW, groundAt(look.mum.x), pose), world);
  });
}

const TRIPS: [string, Skill, number][] = [
  ['rusher', RUSHER, 2],
  ['rusher', RUSHER, 5],
  ['average', AVERAGE, 3],
  ['average', AVERAGE, 8],
  ['average', AVERAGE, 11],
  ['good', GOOD, 4],
  ['good', GOOD, 6],
  ['perfect', PERFECT, 7],
];

describe('the bite beside the hull', () => {
  it.skipIf(ON_CI)('never takes any part of a shark into the boat', () => {
    const inside: string[] = [];
    let strikes = 0;
    for (const [name, skill, seed] of TRIPS) {
      watch(skill, seed, (pose, world) => {
        const { boat } = pose;
        pose.sharks.forEach((shark, index) => {
          if (shark.alpha < 0.05) return;
          if (world.sharks[index]!.mode === 'lunge' || world.sharks[index]!.mode === 'bite') strikes += 1;
          SHARK_BODY.forEach((ball, part) => {
            const at = sharkPoint(shark, ball.x, ball.y, ball.z);
            const local = worldToBoat(boat, at.x, at.y, at.z);
            if (insideHull(local.x, local.y, local.z, ball.r * 0.85)) inside.push(`${name} ${seed} shark ${index} ${world.sharks[index]!.mode} part ${part} at ${pose.time.toFixed(2)}`);
          });
        });
      });
    }
    expect(strikes).toBeGreaterThan(200);
    expect(inside.slice(0, 12)).toEqual([]);
  });

  it('closes its jaws on his arm', () => {
    let bites = 0;
    let furthest = 0;
    for (const seed of [2, 5, 9]) {
      watch(RUSHER, seed, (pose, world) => {
        world.sharks.forEach((shark, index) => {
          // Once the jaws have had the time to find his arm.
          if (shark.mode !== 'bite' || shark.time < 0.2 || shark.time > 0.4) return;
          bites += 1;
          const grip = gripOf(pose.sharks[index]!);
          const father = pose.father;
          furthest = Math.max(furthest, Math.hypot(grip.x - father.x, grip.z - father.z));
        });
      });
    }
    expect(bites).toBeGreaterThan(20);
    // Within an arm's length of him, not through him nor out at sea.
    expect(furthest).toBeLessThan(1.1);
  });
});
