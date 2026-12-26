/** Rocks are rocks: every one rests on the ground under it. */
import { describe, expect, it } from 'vitest';
import { BED, BED_ROCKS, bedHeight, HOME_ROCKS, homeHeight, ISLAND_ROCKS, islandHeight, restingAt, ROCK_SOLE, type Rock } from '../ground';
import { PLACES, ROCK } from '../world';

const SHORES: [string, Rock[], (x: number, z: number) => number][] = [
  ['home', HOME_ROCKS, homeHeight],
  ['island', ISLAND_ROCKS, islandHeight],
  ['sea bed', BED_ROCKS, bedHeight],
];

describe('the ground under the sea', () => {
  it.each(SHORES)('leaves no rock of the %s hanging in the water', (_name, rocks, height) => {
    expect(rocks.length).toBeGreaterThan(10);
    for (const rock of rocks) {
      const sole = restingAt(rock, height) - rock.radius * ROCK_SOLE;
      for (let i = 0; i < 16; i += 1) {
        const angle = (i / 16) * Math.PI * 2;
        for (const reach of [0, 0.35, 0.7]) {
          const under = height(rock.x + Math.cos(angle) * rock.radius * reach, rock.z + Math.sin(angle) * rock.radius * reach);
          expect(sole).toBeLessThanOrEqual(under + 1e-9);
        }
      }
      // And none is swallowed whole.
      expect(restingAt(rock, height) + rock.radius * 0.5).toBeGreaterThan(height(rock.x, rock.z) - 1.2);
    }
  });

  it('runs both shores down to the sea bed without a step', () => {
    for (let x = -30; x < 170; x += 0.5) {
      const height = x < 50 ? homeHeight : islandHeight;
      // Far out towards us it is the bed, and nowhere does it drop like a wall.
      expect(height(x, 2.6)).toBeCloseTo(bedHeight(x, 2.6), 5);
      for (let z = -3; z < 2.6; z += 0.05) expect(Math.abs(height(x, z + 0.05) - height(x, z))).toBeLessThan(0.6);
    }
    expect(homeHeight(30, 0)).toBeLessThan(BED + 0.6);
    expect(islandHeight(PLACES.lighthouse, 0)).toBeCloseTo(ROCK, 1);
  });
});
