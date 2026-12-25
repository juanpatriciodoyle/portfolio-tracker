import { describe, expect, it } from 'vitest';
import { DONUT_HIT_RADIUS, DONUT_LIFT, DONUT_OUTER_RADIUS, sliceAngles, slicePath } from '../donut';

describe('sliceAngles', () => {
  it('shares one turn out in proportion, from 12 o\'clock', () => {
    const [first, second] = sliceAngles([3, 1]);

    expect(first.start).toBeCloseTo(-Math.PI / 2);
    expect(first.end - first.start).toBeCloseTo(Math.PI * 1.5);
    expect(second.start).toBe(first.end);
    expect(second.end - second.start).toBeCloseTo(Math.PI * 0.5);
  });

  it('gives no slices when there is nothing to share out', () => {
    expect(sliceAngles([])).toEqual([]);
    expect(sliceAngles([0, 0])).toEqual([]);
  });
});

describe('slicePath', () => {
  it('draws the whole turn as two circles', () => {
    const [only] = sliceAngles([10]);

    expect(slicePath(only).match(/A /g)).toHaveLength(2);
    expect(slicePath(only)).not.toContain('L ');
  });

  it('takes the long way round only past half a turn', () => {
    const [big, small] = sliceAngles([3, 1]);

    expect(slicePath(big)).toContain(`A ${DONUT_OUTER_RADIUS} ${DONUT_OUTER_RADIUS} 0 1 1`);
    expect(slicePath(small)).toContain(`A ${DONUT_OUTER_RADIUS} ${DONUT_OUTER_RADIUS} 0 0 1`);
  });

  it('reads the pointer as far out as a lifted slice reaches', () => {
    expect(DONUT_HIT_RADIUS).toBeCloseTo(DONUT_OUTER_RADIUS * DONUT_LIFT);
  });
});
