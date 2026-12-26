import { describe, it, expect } from 'vitest';
import { firstSteps, homeView, isEmptyAccount } from '../emptyAccount';

const nothing = { positions: [], soldAssets: [], cashBalance: 0, netWorth: 0, moneyPutIn: 0 };

describe('isEmptyAccount: nothing was ever logged', () => {
  it('is true with no holdings, no sales, no cash and no money put in', () => {
    expect(isEmptyAccount(nothing)).toBe(true);
  });

  it('is false with something held', () => {
    expect(isEmptyAccount({ ...nothing, positions: [{}] as never })).toBe(false);
  });

  it('is false after everything was sold: the history is there', () => {
    expect(isEmptyAccount({ ...nothing, soldAssets: [{}] as never })).toBe(false);
  });

  it('is false with only cash', () => {
    expect(isEmptyAccount({ ...nothing, cashBalance: 500, netWorth: 500, moneyPutIn: 500 })).toBe(false);
  });

  it('is false when money was put in and taken out again, which still leaves a history', () => {
    expect(isEmptyAccount({ ...nothing, moneyPutIn: 100 })).toBe(false);
  });
});

describe('homeView: which home to show', () => {
  const held = { ...nothing, positions: [{}] as never };

  it('waits while the first answer is on its way', () => {
    expect(homeView('loading', nothing)).toBe('loading');
  });

  it('asks for a first transaction only after a successful answer with nothing in it', () => {
    expect(homeView('ready', nothing)).toBe('first-transaction');
  });

  it('shows the portfolio after a successful answer with something in it', () => {
    expect(homeView('ready', held)).toBe('portfolio');
  });

  it('shows the failure, never the card of a new account, when the server could not answer (the empty figures are not an answer)', () => {
    expect(homeView('failed', nothing)).toBe('failed');
    expect(homeView('failed', held)).toBe('failed');
  });
});

describe('firstSteps: the one thing a new account is asked next', () => {
  const nothingYet = { hasPortfolio: false, hasHome: false, skipped: [] } as const;

  it('asks what the person has when nothing is known yet', () => {
    expect(firstSteps(nothingYet)).toEqual({ ask: 'have', skipped: [], done: { have: false, month: false } });
  });

  it('asks about their month once something is saved', () => {
    expect(firstSteps({ ...nothingYet, hasPortfolio: true })).toEqual({ ask: 'month', skipped: [], done: { have: true, month: false } });
  });

  it('asks what they have when the home was saved first', () => {
    expect(firstSteps({ ...nothingYet, hasHome: true })).toEqual({ ask: 'have', skipped: [], done: { have: false, month: true } });
  });

  it('keeps a step that was put off as one line, and moves to the next', () => {
    expect(firstSteps({ ...nothingYet, skipped: ['have'] })).toMatchObject({ ask: 'month', skipped: ['have'] });
    expect(firstSteps({ ...nothingYet, hasPortfolio: true, skipped: ['month'] })).toMatchObject({ ask: null, skipped: ['month'] });
  });

  it('asks for nothing when both were put off, and still offers both', () => {
    expect(firstSteps({ ...nothingYet, skipped: ['month', 'have'] })).toMatchObject({ ask: null, skipped: ['have', 'month'] });
  });

  it('forgets a skip once the step is done', () => {
    expect(firstSteps({ ...nothingYet, hasPortfolio: true, skipped: ['have'] })).toMatchObject({ ask: 'month', skipped: [] });
  });

  it('is over for good when both are done', () => {
    expect(firstSteps({ hasPortfolio: true, hasHome: true, skipped: ['have', 'month'] })).toEqual({ ask: null, skipped: [], done: { have: true, month: true } });
  });

  it('never asks for a home it could not read, nor lists it as put off', () => {
    expect(firstSteps({ ...nothingYet, hasHome: null })).toMatchObject({ ask: 'have', skipped: [] });
    expect(firstSteps({ hasPortfolio: true, hasHome: null, skipped: ['month'] })).toMatchObject({ ask: null, skipped: [] });
  });
});
