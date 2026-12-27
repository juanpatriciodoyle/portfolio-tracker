/** The taquirari: it never jumps, it keeps the beat, and everyone ends by the fire. */
import { describe, expect, it } from 'vitest';
import { BEAT, dance, DANCERS, FIGURES, FLOOR } from '../dance';
import { wrapAngle } from '../math';
import { TUNES } from '../score';
import { DANCE_ON } from '../sound';
import { DAWN_SECONDS } from '../step';
import { PLACES, STEP } from '../world';

describe('the dance home', () => {
  it('lasts as long as its tune does', () => {
    expect(FIGURES.end).toBe(DAWN_SECONDS + DANCE_ON);
    expect(BEAT).toBeCloseTo(60 / TUNES.home.tempo);
  });

  it('never jumps from one frame to the next, through all four figures', () => {
    for (const dancer of DANCERS) {
      let before = null;
      for (let seconds = 0; seconds < FIGURES.end; seconds += STEP) {
        const now = dance(dancer, seconds, seconds / BEAT);
        if (before && now) {
          expect(Math.abs(now.x - before.x), `${dancer} x at ${seconds.toFixed(2)}`).toBeLessThan(0.12);
          expect(Math.abs(now.z - before.z), `${dancer} z at ${seconds.toFixed(2)}`).toBeLessThan(0.08);
          expect(Math.abs(now.hop - before.hop), `${dancer} hop at ${seconds.toFixed(2)}`).toBeLessThan(0.05);
          expect(Math.abs(wrapAngle(now.yaw - before.yaw)), `${dancer} turn at ${seconds.toFixed(2)}`).toBeLessThan(0.45);
          for (const [joint, angle] of Object.entries(now.angles)) {
            expect(Math.abs(angle - (before.angles[joint as keyof typeof now.angles] ?? 0)), `${dancer} ${joint} at ${seconds.toFixed(2)}`).toBeLessThan(0.45);
          }
        }
        before = now;
      }
    }
  });

  it('begins with her alone, and brings the others in figure by figure', () => {
    expect(dance('mother', 1, 2)).not.toBeNull();
    for (const other of ['father', 'twinA', 'twinB'] as const) expect(dance(other, 1, 2)).toBeNull();
    for (const dancer of DANCERS) expect(dance(dancer, FIGURES.ring + 2, 20)).not.toBeNull();
    for (const dancer of DANCERS) expect(dance(dancer, FIGURES.end, 39)).toBeNull();
  });

  it('keeps his hands in hers as they whirl one way and then the other', () => {
    const angle = (seconds: number) => {
      const [his, hers] = [dance('father', seconds, 0)!, dance('mother', seconds, 0)!];
      expect(Math.hypot(his.x - hers.x, his.z - hers.z)).toBeLessThan(0.82);
      return Math.atan2(his.z - hers.z, his.x - hers.x);
    };
    const turned = (from: number) => wrapAngle(angle(from + 0.1) - angle(from));
    const middle = (FIGURES.pair + FIGURES.ring) / 2;
    expect(Math.sign(turned(middle - 2))).not.toBe(Math.sign(turned(middle + 2)));
  });

  it('leads them from the floor to the fire, she in front', () => {
    const at = (dancer: (typeof DANCERS)[number]) => dance(dancer, FIGURES.end - STEP, 39)!.x;
    expect(at('mother')).toBeLessThan(FLOOR - 1);
    expect(at('mother')).toBeGreaterThan(PLACES.fire);
    expect(at('father')).toBeGreaterThan(at('mother'));
    expect(at('twinA')).toBeGreaterThan(at('father'));
    expect(at('twinB')).toBeGreaterThan(at('twinA'));
  });
});
