import { GUEST_SESSION_MS, guestSessionEnd } from '../domain/guestAccount';

const START = new Date('2026-11-23T10:00:00.000Z');

describe('a demo guest session', () => {
  it('lasts exactly one hour', () => {
    expect(GUEST_SESSION_MS).toBe(3_600_000);
    expect(guestSessionEnd(START)).toEqual(new Date('2026-11-23T11:00:00.000Z'));
  });

});
