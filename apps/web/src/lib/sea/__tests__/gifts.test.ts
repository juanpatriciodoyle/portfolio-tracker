/** Every trip won adds two things at home, and they stay. */
import { describe, expect, it } from 'vitest';
import type { View } from '../camera';
import { GIFTS, inTurn, isWon, toborochiAt } from '../gifts';
import { newKept } from '../keep';
import { newLook, stepLook } from '../look';
import { capture, newPose } from '../pose';
import { newWorld, STEP } from '../world';
import { seeded } from './players';

const VIEW: View = { width: 1440, height: 900, bottom: 650 };

/** A night at rest at home with `trips` already won, and what is drawn of it. */
function home(trips: number) {
  const world = newWorld(1, [], null, { ...newKept(), trips });
  const look = newLook();
  const random = seeded(5);
  const pose = newPose();
  const after = (seconds: number) => {
    for (let i = 0; i < seconds / STEP; i += 1) stepLook(look, world, { view: VIEW, playing: false, invited: false }, STEP, random);
    return capture(world, look, VIEW, 0, pose).gifts;
  };
  return { world, after };
}

const won = (trips: number) => GIFTS.map((_, index) => (index < trips * 2 ? 1 : 0));

describe('home grows', () => {
  it('brings two things with each trip won, the oven with the third, and all of them after five', () => {
    const brought = [1, 2, 3, 4, 5].map((trips) => GIFTS.filter((gift) => isWon(gift, trips) && !isWon(gift, trips - 1)));
    expect(brought).toEqual([
      ['patuju', 'hammock'],
      ['fileteado', 'lights'],
      ['oven', 'swing'],
      ['sapling', 'macaw'],
      ['telescope', 'blossom'],
    ]);
  });

  it('has from the first frame what other trips won', () => {
    for (let trips = 0; trips <= GIFTS.length / 2 + 1; trips += 1) expect(home(trips).after(STEP)).toEqual(won(trips));
  });

  it('adds the next two with each trip won, gently, and keeps all the others', () => {
    const { world, after } = home(0);
    after(STEP);
    for (let trips = 1; trips <= GIFTS.length / 2; trips += 1) {
      world.memory.trips = trips;
      let last = [0, 0];
      for (let frame = 0; frame < 240; frame += 1) {
        const gifts = after(1 / 60);
        const coming = gifts.slice(2 * trips - 2, 2 * trips);
        coming.forEach((gift, index) => {
          expect(gift - last[index]!).toBeLessThan(0.1);
          expect(gift).toBeGreaterThanOrEqual(last[index]! - 0.001);
        });
        expect(gifts.slice(0, 2 * trips - 2).every((gift) => gift > 0.999)).toBe(true);
        expect(gifts.slice(2 * trips).every((gift) => gift === 0)).toBe(true);
        last = coming;
      }
      expect(Math.min(...last)).toBeGreaterThan(0.999);
    }
  });
});

describe('the toborochi', () => {
  it('is young at first, then grown, swollen and in flower', () => {
    expect(toborochiAt(0, 0).size).toBe(0);
    const young = toborochiAt(1, 0);
    const grown = toborochiAt(1, 1);
    expect(young.flowers).toBe(0);
    expect(grown).toMatchObject({ size: 1, girth: 1, flowers: 1 });
    expect(grown.leaves).toBeLessThan(young.leaves);
    expect(young.size).toBeLessThan(0.6);
    expect(young.girth).toBeLessThan(grown.girth);
  });

  it('opens its flowers one after another, all of them by the end', () => {
    const count = 40;
    const all = (amount: number) => Array.from({ length: count }, (_, index) => inTurn(index, count, amount));
    expect(all(0).every((open) => open === 0)).toBe(true);
    expect(all(1).every((open) => open === 1)).toBe(true);
    const half = all(0.5);
    expect(half[0]).toBeGreaterThan(half[count - 1]!);
  });
});
