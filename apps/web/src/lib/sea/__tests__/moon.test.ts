/** The moon worked out, against the phases the US Naval Observatory publishes for 2026 (aa.usno.navy.mil). */
import { describe, expect, it } from 'vitest';
import { litPath, litSide, moonAt, southern } from '../moon';

// n new, w first quarter, f full, l last quarter; times in UTC.
const PUBLISHED = [
  'f 2026-01-03T10:03Z', 'l 2026-01-10T15:48Z', 'n 2026-01-18T19:52Z', 'w 2026-01-26T04:47Z', 'f 2026-02-01T22:09Z',
  'l 2026-02-09T12:43Z', 'n 2026-02-17T12:01Z', 'w 2026-02-24T12:27Z', 'f 2026-03-03T11:38Z', 'l 2026-03-11T09:38Z',
  'n 2026-03-19T01:23Z', 'w 2026-03-25T19:18Z', 'f 2026-04-02T02:12Z', 'l 2026-04-10T04:51Z', 'n 2026-04-17T11:52Z',
  'w 2026-04-24T02:32Z', 'f 2026-05-01T17:23Z', 'l 2026-05-09T21:10Z', 'n 2026-05-16T20:01Z', 'w 2026-05-23T11:11Z',
  'f 2026-05-31T08:45Z', 'l 2026-06-08T10:00Z', 'n 2026-06-15T02:54Z', 'w 2026-06-21T21:55Z', 'f 2026-06-29T23:56Z',
  'l 2026-07-07T19:29Z', 'n 2026-07-14T09:43Z', 'w 2026-07-21T11:05Z', 'f 2026-07-29T14:36Z', 'l 2026-08-06T02:21Z',
  'n 2026-08-12T17:37Z', 'w 2026-08-20T02:46Z', 'f 2026-08-28T04:18Z', 'l 2026-09-04T07:51Z', 'n 2026-09-11T03:27Z',
  'w 2026-09-18T20:44Z', 'f 2026-09-26T16:49Z', 'l 2026-10-03T13:25Z', 'n 2026-10-10T15:50Z', 'w 2026-10-18T16:12Z',
  'f 2026-10-26T04:12Z', 'l 2026-11-01T20:28Z', 'n 2026-11-09T07:02Z', 'w 2026-11-17T11:48Z', 'f 2026-11-24T14:53Z',
  'l 2026-12-01T06:08Z', 'n 2026-12-09T00:52Z', 'w 2026-12-17T05:42Z', 'f 2026-12-24T01:28Z', 'l 2026-12-30T18:59Z',
] as const;

describe('the moon', () => {
  it.each(PUBLISHED)('is as published: %s', (row) => {
    const [kind, at] = row.split(' ') as [string, string];
    const date = new Date(at);
    const { lit } = moonAt(date);
    const before = moonAt(new Date(date.getTime() - 36 * 3600e3));
    const after = moonAt(new Date(date.getTime() + 36 * 3600e3));
    if (kind === 'n') {
      expect(lit).toBeLessThan(0.01);
      expect([before.waxing, after.waxing]).toEqual([false, true]);
    } else if (kind === 'f') {
      expect(lit).toBeGreaterThan(0.99);
      expect([before.waxing, after.waxing]).toEqual([true, false]);
    } else {
      expect(Math.abs(lit - 0.5)).toBeLessThan(0.02);
      expect(moonAt(date).waxing).toBe(kind === 'w');
    }
  });

  it('is drawn as a crescent, a half or a swelling moon', () => {
    // The way back up the middle bulges to the lit side for a crescent and away from it past the half.
    expect(litPath(0.2, 25)).toBe('M 0 -25 A 25 25 0 0 1 0 25 A 15 25 0 0 0 0 -25 Z');
    expect(litPath(0.5, 25)).toContain('A 0 25 0 0 0 0 -25');
    expect(litPath(0.9, 25)).toBe('M 0 -25 A 25 25 0 0 1 0 25 A 20 25 0 0 1 0 -25 Z');
  });

  it('is seen the other way up south of the equator', () => {
    for (const zone of ['America/Argentina/Buenos_Aires', 'America/Buenos_Aires', 'America/La_Paz', 'Australia/Sydney', 'Pacific/Auckland']) expect(southern(zone)).toBe(true);
    for (const zone of ['Europe/Madrid', 'America/New_York', 'America/Mexico_City', 'Asia/Tokyo', 'UTC', '']) expect(southern(zone)).toBe(false);
    const growing = { lit: 0.3, waxing: true };
    // A growing moon is lit on the right in the north, on the left in the south.
    expect(litSide(growing, false)).toBe(1);
    expect(litSide(growing, true)).toBe(-1);
    expect(litSide({ lit: 0.3, waxing: false }, false)).toBe(-1);
    expect(litSide({ lit: 0.3, waxing: false }, true)).toBe(1);
  });
});
