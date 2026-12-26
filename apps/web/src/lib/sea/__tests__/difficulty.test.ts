/**
 * The trips played hundreds of times over by simulated players, to hold their balance. It is meant to be forgiving: the
 * father has three lives, and no lunge is too quick to answer. Each trip has two of the five weathers, drawn at random.
 * These players are a model, not people: how much harder a shark or a reef is to see in the dark is a guess (`DARK` in
 * `players.ts`), and the balance a person feels has to be judged by playing. They are not run on CI (`ON_CI`).
 */
import { describe, expect, it } from 'vitest';
import { NIGHTS_BUILT } from '../nights';
import { AVERAGE, GOOD, ON_CI, PERFECT, RUSHER, winRate } from './players';

const ROUNDS = 150;

describe.skipIf(ON_CI)('the first trip', { timeout: 120_000 }, () => {
  it('is never won by rushing there and back without reading anything', () => {
    expect(winRate(RUSHER, ROUNDS).rate).toBe(0);
  });

  it('is won about half the time by an average player', () => {
    const { rate } = winRate(AVERAGE, ROUNDS);
    expect(rate).toBeGreaterThan(0.4);
    expect(rate).toBeLessThan(0.65);
  });

  it('is nearly always won by a good one', () => {
    expect(winRate(GOOD, ROUNDS).rate).toBeGreaterThan(0.85);
  });

  it('is usually lost by a good player who never uses the light', () => {
    expect(winRate({ ...GOOD, lights: false }, ROUNDS).rate).toBeLessThan(0.5);
  });

  it('has nothing that could not be answered, and lasts about two minutes, the climb included', () => {
    const { rate, seconds } = winRate(PERFECT, ROUNDS);
    expect(rate).toBeGreaterThan(0.97);
    expect(seconds).toBeGreaterThan(75);
    expect(seconds).toBeLessThan(135);
  });
});

describe.skipIf(ON_CI)('the hardest trip', { timeout: 120_000 }, () => {
  it('is seldom won by an average player, and not always by a good one', () => {
    expect(winRate(AVERAGE, ROUNDS, NIGHTS_BUILT).rate).toBeLessThan(0.3);
    const { rate } = winRate(GOOD, ROUNDS, NIGHTS_BUILT);
    expect(rate).toBeGreaterThan(0.6);
    expect(rate).toBeLessThan(0.9);
  });

  it('can still be won by one who sees everything', () => {
    expect(winRate(PERFECT, ROUNDS, NIGHTS_BUILT).rate).toBeGreaterThan(0.97);
  });
});
