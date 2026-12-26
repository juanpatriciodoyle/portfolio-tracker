import { describe, expect, it } from 'vitest';
import { cameFrom, CANDLE, candleSpot, type Candles } from '../locks/candles';
import { GEAR, PEGS, readGears, type Gears } from '../locks/gears';
import { drag, focusOf, isOpen, LAYOUT, layoutOf, newLock, nextTurn, PIECES, piecesOf, press, scoreOf, settingOf, turnPiece, workingOf, type Lock } from '../locks/lock';
import { BLINK, blinking, SHUTTERS, type Shutters } from '../locks/shutters';
import { floorY, FLOORS, PANEL, pieceAt, SHUTTER, shutterX, stairAt, TOWER, towerRadius } from '../tower';
import { PLACES } from '../world';
import { seeded } from './players';

const gears = (seed: number) => newLock(1, seeded(seed)) as Gears;
const candles = (seed: number) => newLock(2, seeded(seed)) as Candles;
/** All sixteen candles, the flame at the bottom left, to walk about by hand. */
const square = (): Candles => ({ kind: 'candles', places: Array.from({ length: 16 }, (_, place) => place), path: [0] });

/** Follows the glimmer until it opens; how many turns that took. */
function solve(lock: Lock): number {
  let turns = 0;
  while (!isOpen(lock) && turns < 100) {
    expect(turnPiece(lock, nextTurn(lock)!)).toBe(true);
    turns += 1;
  }
  expect(isOpen(lock)).toBe(true);
  expect(nextTurn(lock)).toBeNull();
  return turns;
}

/** Where the flame could go from here and light another candle. */
function onward(lock: Candles): number[] {
  const at = candleSpot(lock.places[lock.path.at(-1)!]!);
  return lock.places.flatMap((place, piece) => {
    const spot = candleSpot(place);
    return !lock.path.includes(piece) && Math.abs(Math.hypot(spot.x - at.x, spot.y - at.y) - CANDLE.cell) < 1e-6 ? [piece] : [];
  });
}

describe('the locks', () => {
  it.each([
    [0, 'shutters', 3, 100],
    [1, 'gears', PEGS, 900],
    [2, 'candles', 13, 500],
  ])('are new every time, shut, and can always be opened by the glimmer (floor %i: %s)', (floor, kind, most, different) => {
    const seen = new Set<string>();
    for (let seed = 1; seed <= 1000; seed += 1) {
      const lock = newLock(floor, seeded(seed));
      expect(lock.kind).toBe(kind);
      expect(isOpen(lock)).toBe(false);
      seen.add(JSON.stringify(lock));
      expect(solve(lock)).toBeLessThanOrEqual(most);
    }
    expect(seen.size).toBeGreaterThan(different);
  });

  it('score each glimmered turn higher than all before it', () => {
    for (let floor = 0; floor < 3; floor += 1) {
      for (let seed = 1; seed <= 100; seed += 1) {
        const lock = newLock(floor, seeded(seed));
        while (!isOpen(lock)) {
          const before = scoreOf(lock);
          turnPiece(lock, nextTurn(lock)!);
          expect(scoreOf(lock)).toBeGreaterThan(before);
        }
      }
    }
  });

  it('keep to what the picture can carry, and a layout that stays while they are up', () => {
    for (let floor = 0; floor < 3; floor += 1) {
      for (let seed = 1; seed <= 100; seed += 1) {
        const lock = newLock(floor, seeded(seed));
        const layout = layoutOf(lock);
        expect(layout).toHaveLength(LAYOUT);
        expect(piecesOf(lock)).toBeLessThanOrEqual(PIECES);
        solve(lock);
        expect(layoutOf(lock)).toEqual(layout);
        // A spring to more than this from nothing would move too much in one frame.
        for (let piece = 0; piece < piecesOf(lock); piece += 1) {
          expect(settingOf(lock, piece, 0)).toBeGreaterThanOrEqual(0);
          expect(settingOf(lock, piece, 0)).toBeLessThanOrEqual(2);
        }
      }
    }
  });

  it('shutters: the lamp blinks its signal long and short, and rests before starting again', () => {
    const { signal } = newLock(0, seeded(3)) as Shutters;
    expect(signal).toHaveLength(SHUTTERS);
    let time = 0;
    for (const long of signal) {
      const flash = long ? BLINK.long : BLINK.short;
      expect(blinking(signal, time + 0.05)).toBe(true);
      expect(blinking(signal, time + flash - 0.05)).toBe(true);
      expect(blinking(signal, time + flash + 0.05)).toBe(false);
      time += flash + BLINK.gap;
    }
    expect(blinking(signal, time + BLINK.pause - 0.05)).toBe(false);
    expect(blinking(signal, time + BLINK.pause + 0.05)).toBe(true);
  });
});

describe('the gears', () => {
  it('have one size for each peg that touches the gear before it, the last touching the clock', () => {
    for (let seed = 1; seed <= 1000; seed += 1) {
      const lock = gears(seed);
      const wheels = [lock.drive, ...lock.pegs, lock.clock];
      const radii = [GEAR.drive, ...lock.fits.map((size) => GEAR.radius[size]!), GEAR.clock];
      for (let i = 1; i < wheels.length; i += 1) {
        const link = Math.hypot(wheels[i]!.x - wheels[i - 1]!.x, wheels[i]!.y - wheels[i - 1]!.y);
        expect(link).toBeCloseTo(radii[i - 1]! + radii[i]!);
        if (i > PEGS) continue;
        // Any other size stands well clear or well over: enough to be seen.
        GEAR.radius.forEach((radius, size) => size !== lock.fits[i - 1] && expect(Math.abs(link - radii[i - 1]! - radius)).toBeGreaterThan(0.035));
      }
      readGears(layoutOf(lock)).fit.forEach((radius, peg) => expect(radius).toBeCloseTo(radii[peg + 1]!));
    }
  });

  it('stand on the panel from left to right, touching nothing but their neighbours', () => {
    for (let seed = 1; seed <= 1000; seed += 1) {
      const lock = gears(seed);
      const wheels = [lock.drive, ...lock.pegs, lock.clock];
      const radii = [GEAR.drive, ...lock.fits.map((size) => GEAR.radius[size]!), GEAR.clock];
      expect(lock.pegs).toHaveLength(PEGS);
      expect(new Set(lock.fits).size).toBe(GEAR.radius.length);
      wheels.forEach((wheel, i) => {
        expect(Math.max(Math.abs(wheel.x), Math.abs(wheel.y)) + radii[i]! + GEAR.tooth).toBeLessThan(PANEL.size / 2);
        if (i > 0) expect(wheel.x).toBeGreaterThan(wheels[i - 1]!.x);
        for (let j = 0; j < i - 1; j += 1) expect(Math.hypot(wheel.x - wheels[j]!.x, wheel.y - wheels[j]!.y)).toBeGreaterThan(radii[i]! + radii[j]! + 2 * GEAR.tooth);
      });
      expect(lock.drive.x).toBeLessThan(0);
      expect(lock.clock.x).toBeGreaterThan(0);
    }
  });

  it('start with three pegs wrong or more, and turn only as far as the first of them', () => {
    for (let seed = 1; seed <= 1000; seed += 1) {
      const lock = gears(seed);
      expect(lock.size.filter((size, peg) => size !== lock.fits[peg]).length).toBeGreaterThanOrEqual(3);
    }
    const lock = gears(7);
    lock.size = lock.fits.map((size) => (size + 1) % 3);
    const turning = () => Array.from({ length: PEGS }, (_, peg) => workingOf(lock, peg));
    expect(turning()).toEqual([0, 0, 0, 0, 0]);
    // A right gear further along does not turn while one before it is wrong.
    lock.size[2] = lock.fits[2]!;
    expect(turning()).toEqual([0, 0, 0, 0, 0]);
    expect(scoreOf(lock)).toBe(0);
    lock.size[0] = lock.fits[0]!;
    expect(turning()).toEqual([1, 0, 0, 0, 0]);
    lock.size[1] = lock.fits[1]!;
    expect(turning()).toEqual([1, 1, 1, 0, 0]);
    expect(scoreOf(lock)).toBe(3);
    lock.size = [...lock.fits];
    expect(isOpen(lock)).toBe(true);
  });

  it('take left and right round the pegs, and up and down to a larger or smaller gear as far as they go', () => {
    const lock = gears(3);
    lock.size = [0, 0, 0, 0, 0];
    expect(press(lock, 0, -1, 0)).toEqual({ chosen: PEGS - 1, turned: false });
    expect(press(lock, PEGS - 1, 1, 0)).toEqual({ chosen: 0, turned: false });
    expect(press(lock, 0, 0, -1)).toEqual({ chosen: 0, turned: false });
    expect(press(lock, 0, 0, 1)).toEqual({ chosen: 0, turned: true });
    expect(press(lock, 0, 0, 1)).toEqual({ chosen: 0, turned: true });
    expect(press(lock, 0, 0, 1)).toEqual({ chosen: 0, turned: false });
    expect(lock.size).toEqual([2, 0, 0, 0, 0]);
    expect(settingOf(lock, 0, 0)).toBe(2);
  });

  it('take a click for the next size up, round to the smallest', () => {
    const lock = gears(3);
    lock.size[1] = 0;
    for (const size of [1, 2, 0]) {
      expect(turnPiece(lock, { piece: 1, way: 1 })).toBe(true);
      expect(lock.size[1]).toBe(size);
    }
    turnPiece(lock, { piece: 1, way: -1 });
    expect(lock.size[1]).toBe(2);
    expect(drag(lock, 1)).toBe(false);
  });
});

describe('the candles', () => {
  it('stand twelve to fourteen on the square, the first alight and no other', () => {
    for (let seed = 1; seed <= 1000; seed += 1) {
      const lock = candles(seed);
      expect(lock.places.length).toBeGreaterThanOrEqual(12);
      expect(lock.places.length).toBeLessThanOrEqual(14);
      expect(new Set(lock.places).size).toBe(lock.places.length);
      expect(Math.min(...lock.places)).toBeGreaterThanOrEqual(0);
      expect(Math.max(...lock.places)).toBeLessThan(CANDLE.across ** 2);
      expect(lock.path).toEqual([0]);
      expect(Array.from({ length: lock.places.length }, (_, piece) => workingOf(lock, piece)).reduce((all, alight) => all + alight)).toBe(1);
    }
  });

  it('take the flame only to a candle beside it, never twice, and going back puts the last out', () => {
    const lock = square();
    // Nothing that way off the square.
    expect(press(lock, 0, -1, 0)).toEqual({ chosen: 0, turned: false });
    expect(press(lock, 0, 0, -1)).toEqual({ chosen: 0, turned: false });
    expect(press(lock, 0, 1, 0)).toEqual({ chosen: 1, turned: true });
    // Up is the row above.
    expect(press(lock, 1, 0, 1)).toEqual({ chosen: 5, turned: true });
    expect(candleSpot(5).y).toBeGreaterThan(candleSpot(1).y);
    expect(press(lock, 5, -1, 0)).toEqual({ chosen: 4, turned: true });
    // The first is alight and not the one just left.
    expect(press(lock, 4, 0, -1)).toEqual({ chosen: 4, turned: false });
    expect(lock.path).toEqual([0, 1, 5, 4]);
    expect(press(lock, 4, 1, 0)).toEqual({ chosen: 5, turned: true });
    expect(lock.path).toEqual([0, 1, 5]);
    expect(workingOf(lock, 4)).toBe(0);
  });

  it('let the held pointer draw one candle at a time, and a click go back further', () => {
    const lock = square();
    // Not beside the flame, and not a leap.
    expect(drag(lock, 5)).toBe(false);
    expect(drag(lock, 2)).toBe(false);
    for (const piece of [1, 2, 3, 7]) expect(drag(lock, piece)).toBe(true);
    expect(drag(lock, 7)).toBe(false);
    expect(drag(lock, 1)).toBe(false);
    expect(drag(lock, 3)).toBe(true);
    expect(lock.path).toEqual([0, 1, 2, 3]);
    expect(turnPiece(lock, { piece: 9, way: 1 })).toBe(false);
    expect(turnPiece(lock, { piece: 1, way: 1 })).toBe(true);
    expect(lock.path).toEqual([0, 1]);
    expect(turnPiece(lock, { piece: 1, way: 1 })).toBe(false);
    expect(turnPiece(lock, { piece: 5, way: 1 })).toBe(true);
    expect(lock.path).toEqual([0, 1, 5]);
  });

  it('glimmer back out of a dead end, scoring nothing for the way into it', () => {
    let deadEnds = 0;
    for (let seed = 1; seed <= 1000; seed += 1) {
      const lock = candles(seed);
      const random = seeded(seed + 5000);
      let best = scoreOf(lock);
      for (let free = onward(lock); free.length > 0; free = onward(lock)) {
        drag(lock, free[Math.floor(random() * free.length)]!);
        best = Math.max(best, scoreOf(lock));
      }
      if (isOpen(lock)) continue;
      deadEnds += 1;
      expect(scoreOf(lock)).toBeLessThan(lock.path.length);
      expect(nextTurn(lock)!.piece).toBe(lock.path.at(-2));
      // Back to the last candle from which all can still be lit, and on from there to all of them.
      const good = scoreOf(lock);
      while (lock.path.length > good) {
        expect(nextTurn(lock)!.piece).toBe(lock.path.at(-2));
        turnPiece(lock, nextTurn(lock)!);
        expect(scoreOf(lock)).toBe(good);
      }
      expect(good).toBeLessThanOrEqual(best);
      expect(onward(lock)).toContain(nextTurn(lock)!.piece);
      solve(lock);
      expect(scoreOf(lock)).toBe(lock.places.length);
    }
    expect(deadEnds).toBeGreaterThan(500);
  });

  it('say on the picture which side the flame came from, and keep it while a candle goes out', () => {
    for (let seed = 1; seed <= 300; seed += 1) {
      const lock = candles(seed);
      solve(lock);
      lock.path.forEach((piece, i) => {
        const source = cameFrom(lock.places[piece]!, settingOf(lock, piece, 0));
        expect(source).toBe(i === 0 ? null : lock.places[lock.path[i - 1]!]);
      });
    }
    const lock = square();
    expect(settingOf(lock, 0, 0)).toBe(1);
    expect(settingOf(lock, 1, 0)).toBe(0);
    drag(lock, 1);
    const from = settingOf(lock, 1, 0);
    drag(lock, 0);
    expect(settingOf(lock, 1, from)).toBe(from);
    // Half way to a setting it says nothing yet.
    expect(cameFrom(1, 0.6)).toBeNull();
    expect(cameFrom(1, 1)).toBeNull();
  });

  it('keep the flame in the picture where it is', () => {
    const lock = square();
    expect(focusOf(lock, 0)).toEqual(candleSpot(0));
    drag(lock, 1);
    expect(focusOf(lock, 9)).toEqual(candleSpot(1));
    expect(layoutOf(lock).slice(0, 4)).toEqual([16, 0, 1, 2]);
  });
});

describe('a click on a lock', () => {
  it('turns the shutter under it, and nothing off the panel', () => {
    const lock = newLock(0, seeded(2));
    for (let piece = 0; piece < SHUTTERS; piece += 1) expect(pieceAt(lock, shutterX(piece), SHUTTER.y)).toEqual({ piece, way: 1 });
    expect(pieceAt(lock, 0.9, SHUTTER.y)).toBeNull();
    expect(pieceAt(lock, 0, SHUTTER.lamp)).toBeNull();
  });

  it('finds each gear by its peg, and neither of the wheels that stay', () => {
    for (let seed = 1; seed <= 300; seed += 1) {
      const lock = gears(seed);
      lock.pegs.forEach((peg, piece) => expect(pieceAt(lock, peg.x, peg.y)).toEqual({ piece, way: 1 }));
      expect(pieceAt(lock, lock.drive.x, lock.drive.y)).toBeNull();
      expect(pieceAt(lock, lock.clock.x, lock.clock.y)).toBeNull();
      expect(pieceAt(lock, 0.9, 0.9)).toBeNull();
      expect(focusOf(lock, 2)).toEqual(lock.pegs[2]);
    }
  });

  it('finds each candle, and nothing on a bare place or between four', () => {
    for (let seed = 1; seed <= 100; seed += 1) {
      const lock = candles(seed);
      for (let place = 0; place < CANDLE.across ** 2; place += 1) {
        const spot = candleSpot(place);
        const piece = lock.places.indexOf(place);
        expect(pieceAt(lock, spot.x, spot.y)).toEqual(piece < 0 ? null : { piece, way: 1 });
      }
      expect(pieceAt(lock, 0, 0)).toBeNull();
      expect(pieceAt(lock, 0.9, 0.9)).toBeNull();
    }
  });
});

describe('the stair', () => {
  it('climbs without a break from the foot to the lamp, inside the tower all the way', () => {
    let before = stairAt(0);
    expect(before.y).toBeCloseTo(TOWER.base);
    for (let i = 1; i <= 3000; i += 1) {
      const here = stairAt((i / 3000) * FLOORS);
      expect(Math.hypot(here.x - before.x, here.y - before.y, here.z - before.z)).toBeLessThan(0.02);
      expect(here.y).toBeGreaterThan(before.y);
      expect(Math.hypot(here.x - PLACES.lighthouse, here.z - TOWER.z)).toBeLessThan(towerRadius(here.y));
      before = here;
    }
    expect(before.y).toBeCloseTo(floorY(FLOORS));
  });
});
