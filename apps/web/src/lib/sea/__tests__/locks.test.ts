import { describe, expect, it } from 'vitest';
import { isOpen, newLock, nextTurn, piecesOf, scoreOf, turnPiece, type Lock } from '../locks/lock';
import { GRID, trace, type Mirrors } from '../locks/mirrors';
import type { Rings } from '../locks/rings';
import { BLINK, blinking, type Shutters } from '../locks/shutters';
import { mirrorX, mirrorY, pieceAt, RING_RADII, SHUTTER, shutterX, stairAt, towerRadius, TOWER, floorY, FLOORS } from '../tower';
import { PLACES } from '../world';
import { seeded } from './players';

/** Right turns until it opens; how many that took. */
function solve(lock: Lock): number {
  let turns = 0;
  while (!isOpen(lock) && turns < 100) {
    turnPiece(lock, nextTurn(lock)!);
    turns += 1;
  }
  expect(isOpen(lock)).toBe(true);
  return turns;
}

describe('the locks', () => {
  it.each([
    [0, 'shutters', 3],
    [1, 'rings', 14],
    [2, 'mirrors', 16],
  ])('are new every time, shut, and can always be opened (floor %i: %s)', (floor, kind, most) => {
    const seen = new Set<string>();
    for (let seed = 1; seed <= 1000; seed += 1) {
      const lock = newLock(floor, seeded(seed));
      expect(lock.kind).toBe(kind);
      expect(isOpen(lock)).toBe(false);
      seen.add(JSON.stringify(lock));
      expect(solve(lock)).toBeLessThanOrEqual(most);
    }
    expect(seen.size).toBeGreaterThan(floor === 0 ? 100 : 600);
  });

  it('turn each piece within the lock', () => {
    for (let floor = 0; floor < 3; floor += 1) {
      const lock = newLock(floor, seeded(5));
      for (let piece = 0; piece < piecesOf(lock.kind); piece += 1) {
        const before = JSON.stringify(lock);
        turnPiece(lock, { piece, way: 1 });
        expect(JSON.stringify(lock)).not.toBe(before);
        turnPiece(lock, { piece, way: -1 });
        expect(JSON.stringify(lock)).toBe(before);
      }
    }
  });

  it('score a right turn higher than the setting before it', () => {
    for (let floor = 0; floor < 3; floor += 1) {
      for (let seed = 1; seed <= 100; seed += 1) {
        const lock = newLock(floor, seeded(seed));
        const before = scoreOf(lock);
        turnPiece(lock, nextTurn(lock)!);
        if (!isOpen(lock)) expect(scoreOf(lock)).toBeGreaterThan(before);
      }
    }
  });

  it('rings: turning any one drags another, and it is never fewer than four turns from open', () => {
    for (let seed = 1; seed <= 300; seed += 1) {
      const lock = newLock(1, seeded(seed)) as Rings;
      lock.drags.forEach((row, ring) => expect(row.some((drag, other) => other !== ring && drag !== 0)).toBe(true));
      expect(solve(lock)).toBeGreaterThanOrEqual(4);
    }
  });

  it('mirrors: the light reaches the lens only by leaving the top of its column', () => {
    for (let seed = 1; seed <= 300; seed += 1) {
      const lock = newLock(2, seeded(seed)) as Mirrors;
      expect(trace(lock, lock.answer)).toMatchObject({ lit: true, exit: { x: lock.to, y: GRID } });
      expect(trace(lock, lock.leaning).lit).toBe(false);
    }
  });

  it('shutters: the lamp blinks its signal long and short, and rests before starting again', () => {
    const { signal } = newLock(0, seeded(3)) as Shutters;
    expect(signal).toHaveLength(5);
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

describe('a click on a lock', () => {
  it('turns the piece under it, and nothing off the panel', () => {
    for (let piece = 0; piece < 5; piece += 1) expect(pieceAt('shutters', shutterX(piece), SHUTTER.y)).toEqual({ piece, way: 1 });
    RING_RADII.forEach((radius, piece) => {
      expect(pieceAt('rings', radius, 0)).toEqual({ piece, way: 1 });
      expect(pieceAt('rings', -radius, 0)).toEqual({ piece, way: -1 });
    });
    for (let cell = 0; cell < GRID * GRID; cell += 1) expect(pieceAt('mirrors', mirrorX(cell % GRID), mirrorY(Math.floor(cell / GRID)))).toEqual({ piece: cell, way: 1 });
    for (const kind of ['shutters', 'rings', 'mirrors'] as const) expect(pieceAt(kind, 0.9, 0.9)).toBeNull();
    expect(pieceAt('rings', 0, 0)).toBeNull();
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
