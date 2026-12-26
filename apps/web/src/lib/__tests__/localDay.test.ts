import { describe, expect, it } from 'vitest';
import { localDay } from '../localDay';

describe('localDay', () => {
  it('is the day on the person’s own clock, just after midnight and just before it', () => {
    expect(localDay(new Date(2026, 0, 5, 0, 30))).toBe('2026-01-05');
    expect(localDay(new Date(2026, 0, 5, 23, 30))).toBe('2026-01-05');
  });

  it('writes the month and the day with two digits', () => {
    expect(localDay(new Date(2026, 8, 9, 12))).toBe('2026-09-09');
    expect(localDay(new Date(2026, 11, 31, 12))).toBe('2026-12-31');
  });
});
