/** The order of scenes on a crossing: one at a time, by distance. */
import { describe, expect, it } from 'vitest';
import { COURSE, farOn, newCourse, placeOn, sceneAt, stepCourse, SIGHT_ONE_IN } from '../course';
import { hunting } from '../threats/shark';
import { dangers, pushOf, raging, WEATHERS } from '../weather';
import { atSea, PLACES } from '../world';
import { AVERAGE, PERFECT, playNight, seeded } from './players';

describe('the course of a crossing', () => {
  it('goes calm, sharks, the rescue or the sight, then the sign, by distance', () => {
    const course = { ...newCourse(), leg: 1 as const, friend: 1 as const, sight: -1 as const };
    const at = (far: number) => sceneAt({ ...course, far });
    expect([at(0), at(COURSE.sharks), at(COURSE.interlude), at(COURSE.sign)]).toEqual(['calm', 'sharks', 'rescue', 'sign']);
    expect(sceneAt({ ...course, leg: -1, far: COURSE.interlude })).toBe('sight');
    expect(sceneAt({ ...course, leg: -1, sight: 0, far: COURSE.interlude })).toBe('wood');
    expect(sceneAt({ ...course, leg: -1, sight: 0, far: COURSE.interlude - 1 })).toBe('sharks');
  });

  it('measures each way from the harbour left behind', () => {
    expect(farOn(1, PLACES.homeHarbour + 20)).toBe(20);
    expect(farOn(-1, PLACES.islandHarbour - 20)).toBe(20);
    expect(placeOn(1, 30)).toBe(PLACES.homeHarbour + 30);
    expect(placeOn(-1, 30)).toBe(PLACES.islandHarbour - 30);
  });

  it('skips nothing by stopping and replays nothing by going back', () => {
    const course = newCourse();
    const random = seeded(1);
    stepCourse(course, 1, PLACES.homeHarbour + 25, false, random);
    for (let i = 0; i < 2000; i += 1) stepCourse(course, 1, PLACES.homeHarbour + 25, false, random);
    expect(course.scene).toBe('sharks');
    stepCourse(course, 1, PLACES.homeHarbour + 3, false, random);
    expect(course).toMatchObject({ far: 25, scene: 'sharks' });
    stepCourse(course, 1, PLACES.homeHarbour + 80, true, random);
    expect(course.scene).toBe('weather');
    stepCourse(course, -1, PLACES.islandHarbour, false, random);
    expect(course).toMatchObject({ far: 0, scene: 'calm' });
  });

  it('gives one crossing of each trip a friend, and one trip in four a rare sight on the other', () => {
    const random = seeded(7);
    let out = 0;
    let sights = 0;
    const trips = 4000;
    for (let i = 0; i < trips; i += 1) {
      const course = newCourse();
      stepCourse(course, 1, PLACES.homeHarbour, false, random);
      if (course.friend === 1) out += 1;
      if (course.sight !== 0) {
        sights += 1;
        expect(course.sight).toBe(-course.friend);
      }
    }
    expect(out / trips).toBeCloseTo(0.5, 1);
    expect(sights / trips).toBeCloseTo(1 / SIGHT_ONE_IN, 1);
  });

  it.each(WEATHERS)('never has two dangers at once (%s)', { timeout: 30_000 }, (kind) => {
    for (let seed = 1; seed <= 5; seed += 1) {
      playNight(
        seed % 2 ? AVERAGE : PERFECT,
        seed,
        (world) => {
          const sharks = world.sharks.filter((shark) => hunting(shark.mode)).length;
          const sea = raging(world.weather) ? dangers(world.weather, world.boat, world.boat.vx + pushOf(world.weather, world.boat.lowered)).length : 0;
          expect(sharks > 0 && sea > 0).toBe(false);
          if (sharks > 0) {
            expect(world.course.scene).toBe('sharks');
            expect(atSea(world.boat.x)).toBe(true);
          }
        },
        1,
        [kind, kind],
      );
    }
  });
});
