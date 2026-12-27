import { describe, expect, it } from 'vitest';
import { AT_OVEN, CHORE_SECONDS, KITCHEN_METRES, newMother, onTheWay, SHIRTS, stepMother, type Chore, type Errand, type Mother } from '../mother';
import { PLACES, STEP } from '../world';
import { seeded } from './players';

/** Her day for that long, seen step by step. */
function day(mother: Mother, seconds: number, errand: Errand, watch: (mother: Mother) => void, seed = 4) {
  const random = seeded(seed);
  for (let into = 0; into < seconds; into += STEP) {
    stepMother(mother, errand, STEP, random);
    watch(mother);
  }
}

describe('the mother at home', () => {
  it('never does the same thing twice running, each for six to twelve seconds', () => {
    const mother = newMother();
    const done: Chore[] = [mother.chore];
    const lengths: number[] = [];
    day(mother, 900, null, ({ chore, length }) => {
      if (chore !== done[done.length - 1]) {
        done.push(chore);
        // What follows chopping is over as soon as it is done.
        if (chore !== 'gather' && chore !== 'stoke') lengths.push(length);
      }
    });
    expect(done.length).toBeGreaterThan(40);
    for (let i = 1; i < done.length; i += 1) expect(done[i]).not.toBe(done[i - 1]);
    expect(Math.min(...lengths)).toBeGreaterThanOrEqual(CHORE_SECONDS.least);
    expect(Math.max(...lengths)).toBeLessThanOrEqual(CHORE_SECONDS.least + CHORE_SECONDS.more);
    // All her work gets its turn.
    expect(new Set(done)).toEqual(new Set(['washing', 'fishing', 'asado', 'chopping', 'baking', 'porch', 'gather', 'stoke']));
  });

  it('goes in to bake, and comes out before anything else, never jumping', () => {
    const mother = newMother();
    mother.chore = 'porch';
    mother.time = mother.length;
    // Baking next.
    day(mother, STEP, null, () => undefined);
    Object.assign(mother, { chore: 'baking', time: 0, length: 60 });
    let before = onTheWay(mother.indoor);
    day(mother, 12, null, () => undefined);
    expect(mother.indoor).toBeCloseTo(KITCHEN_METRES, 5);
    expect(mother.time).toBeGreaterThan(1);
    before = onTheWay(mother.indoor);
    let x = mother.x;
    day(mother, 6, 'meet', (each) => {
      const at = onTheWay(each.indoor);
      expect(Math.hypot(at.x - before.x, at.y - before.y, at.z - before.z)).toBeLessThan(0.05);
      // Not a step along the shore until she is out.
      if (each.indoor > 0) expect(each.x).toBe(x);
      before = at;
      x = each.x;
    });
    expect(mother.indoor).toBe(0);
    expect(mother.x).toBeGreaterThan(PLACES.beach - 0.5);
  });

  it('is never idle for two seconds', () => {
    const mother = newMother();
    let still = 0;
    let longest = 0;
    let before = { x: mother.x, time: mother.time, chore: mother.chore };
    day(mother, 600, null, ({ x, time, chore }) => {
      still = x === before.x && time === before.time && chore === before.chore ? still + STEP : 0;
      longest = Math.max(longest, still);
      before = { x, time, chore };
    });
    expect(longest).toBeLessThan(2);
  });

  it.each([
    ['on the fire before the clay oven is won', false, PLACES.fire - 0.95],
    ['in the clay oven once it is', true, AT_OVEN.x],
  ])('puts every load she chops %s', (_name, oven, spot) => {
    const mother = newMother();
    mother.oven = oven;
    let loads = 0;
    let chopped = false;
    day(mother, 900, null, (each) => {
      if (chopped && !each.chopped) {
        loads += 1;
        expect(each.x).toBeCloseTo(spot, 1);
      }
      chopped = each.chopped;
    });
    expect(loads).toBeGreaterThan(5);
  });

  it('goes back to wood left lying, whatever she was called away for', () => {
    const mother = newMother();
    Object.assign(mother, { chore: 'chopping', chopped: true });
    day(mother, 6, 'meet', () => undefined);
    day(mother, STEP, null, () => undefined);
    expect([mother.chore, mother.chopped]).toEqual(['gather', true]);
  });

  it('keeps no more shirts on the line than it holds', () => {
    day(newMother(), 900, null, ({ shirts }) => {
      expect(shirts).toBeGreaterThanOrEqual(0);
      expect(shirts).toBeLessThanOrEqual(SHIRTS);
    });
  });

  it('runs into the sea to meet them, and down with blankets after a lost night', () => {
    const mother = newMother();
    day(mother, 8, 'meet', () => undefined);
    expect(mother.x).toBeGreaterThan(PLACES.beach - 0.5);
    day(mother, 6, 'comfort', () => undefined);
    expect(mother.x).toBeLessThan(0);
    expect(mother.errandTime).toBeGreaterThan(0);
    const before = mother.chore;
    day(mother, STEP * 2, null, () => undefined);
    expect(mother.chore).not.toBe(before);
  });
});
