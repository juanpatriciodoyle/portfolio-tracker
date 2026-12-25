import { describe, expect, it } from 'vitest';
import { layerShift, pointerFromCentre } from '../parallax';

const screen = { width: 1000, height: 500 };

describe('pointerFromCentre', () => {
  it('is zero in the middle and one at the edges', () => {
    expect(pointerFromCentre({ x: 500, y: 250 }, screen)).toEqual({ x: 0, y: 0 });
    expect(pointerFromCentre({ x: 0, y: 500 }, screen)).toEqual({ x: -1, y: 1 });
  });

  it('never passes the edge, even when the pointer is outside the window', () => {
    expect(pointerFromCentre({ x: 4000, y: -90 }, screen)).toEqual({ x: 1, y: -1 });
  });

  it('stays still when the window has no size to measure against', () => {
    expect(pointerFromCentre({ x: 10, y: 10 }, { width: 0, height: 0 })).toEqual({ x: 0, y: 0 });
  });
});

describe('layerShift', () => {
  it('moves against the pointer, nearer layers further', () => {
    expect(layerShift(1, 8)).toBe(-8);
    expect(layerShift(1, 34)).toBe(-34);
    expect(layerShift(-0.5, 18)).toBe(9);
  });

  it('rests at a plain zero', () => {
    expect(layerShift(0, 18)).toBe(0);
  });
});
