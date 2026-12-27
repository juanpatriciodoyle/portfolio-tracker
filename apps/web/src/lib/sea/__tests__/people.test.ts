/** How the family carry themselves: nobody walks backwards, and the shutters open only for salteñas. */
import { describe, expect, it } from 'vitest';
import type { View } from '../camera';
import type { Dancer } from '../dance';
import { newLook, settle, stepLook, type Look, type Person } from '../look';
import { KITCHEN_METRES } from '../mother';
import { stepWorld } from '../step';
import { newWorld, NO_INPUT, STEP, type World } from '../world';
import { AVERAGE, PERFECT, playNight, seeded } from './players';

const VIEW: View = { width: 1440, height: 900, bottom: 650 };

/** Watches a figure's steps: walking one way, it is turned that way. */
function watcher() {
  const last = new Map<string, number>();
  return (name: string, x: number, yaw: number, counting: boolean, seconds: number) => {
    const before = last.get(name);
    last.set(name, x);
    if (before === undefined || !counting) return;
    const speed = (x - before) / seconds;
    // Anything slower than this is a shift of weight, not a walk.
    if (Math.abs(speed) < 0.6) return;
    expect(Math.cos(yaw) * Math.sign(speed), `${name} walking backwards at x ${x.toFixed(2)}`).toBeGreaterThan(-0.15);
  };
}

/** One step of the rules and the looks, and then what the family are doing. */
function follow(look: Look, world: World, watch: ReturnType<typeof watcher>, random: () => number, playing: boolean): void {
  stepLook(look, world, { view: VIEW, playing, invited: false }, STEP, random);
  // A dancer in their place steps to every side; on the way there they run, and are watched like anyone.
  const dancing = (who: Dancer) => look.dance[who].weight.x > 0.01 && look.dance[who].gap < 0.3;
  for (const [name, who] of [['father', look.father], ['twinA', look.twinA], ['twinB', look.twinB]] as ['father' | 'twinA' | 'twinB', Person][]) {
    // Ashore and out of the tower, on their own feet (not towed on skis).
    watch(name, who.at.x, who.figure.yaw.x, who.ashore.x > 0.995 && world.tower.climb <= -1 && look.gear.skis.x < 0.05 && !dancing(name), STEP);
  }
  watch('mother', look.mum.x, look.mother.yaw.x, look.mum.indoor === 0 && look.wade.x < 0.01 && !dancing('mother'), STEP);
}

describe('the family', () => {
  it.each([
    ['a trip won', PERFECT, 3],
    ['another', AVERAGE, 11],
  ] as const)('never walk backwards: %s and what follows', (_name, skill, seed) => {
    const look = newLook();
    const random = seeded(9);
    const watch = watcher();
    let last: World | null = null;
    let settled = false;
    playNight(skill, seed, (world) => {
      if (!settled) settle(look, world, { view: VIEW, playing: true, invited: false }, STEP, random);
      settled = true;
      if (last) follow(look, last, watch, random, true);
      last = world;
    });
    const world = last!;
    for (let i = 0; i < 120 * 40; i += 1) {
      stepWorld(world, NO_INPUT, random);
      follow(look, world, watch, random, true);
    }
  });

  it('never walk backwards through a whole day of the mother at home', () => {
    const look = newLook();
    const world = newWorld(1);
    const random = seeded(3);
    const watch = watcher();
    settle(look, world, { view: VIEW, playing: false, invited: false }, STEP, random);
    for (let i = 0; i < 120 * 600; i += 1) follow(look, world, watch, random, false);
  });

  it('open the kitchen’s shutters only for salteñas', () => {
    const look = newLook();
    const world = newWorld(1);
    const random = seeded(4);
    settle(look, world, { view: VIEW, playing: false, invited: false }, STEP, random);
    let lastAtWindow = Number.NEGATIVE_INFINITY;
    let opened = 0;
    for (let i = 0; i < 120 * 600; i += 1) {
      world.time += STEP;
      stepLook(look, world, { view: VIEW, playing: false, invited: false }, STEP, random);
      const atWindow = look.mum.chore === 'baking' && look.mum.indoor >= KITCHEN_METRES - 0.05;
      if (atWindow) lastAtWindow = world.time;
      if (look.home.hatch.x > 0.1) {
        opened += 1;
        expect(world.time - lastAtWindow).toBeLessThan(1.5);
      }
    }
    expect(opened).toBeGreaterThan(120 * 5);
  });
});
