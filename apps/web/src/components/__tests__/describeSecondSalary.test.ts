import { describe, expect, it } from 'vitest';
import { makeSecondSalary } from '../../test/fixtures';
import { translateEnglish } from '../../i18n/translate';
import { describeSecondSalary } from '../describeSecondSalary';

const EXPLANATION = translateEnglish('secondSalary.explanation');

const describeIt = (overrides = {}) => describeSecondSalary(makeSecondSalary(overrides), 'en-US');

describe('describeSecondSalary', () => {
  it('explains what a second salary is in one plain sentence', () => {
    expect(EXPLANATION).toBe(
      'The monthly income your portfolio could pay you. Food, transport and leisure are not counted in your costs.'
    );
    expect(describeIt().explanation).toBe(EXPLANATION);
  });

  it('shows what the portfolio pays each month', () => {
    expect(describeIt().income).toBe('€1,000 / month');
    expect(describeIt({ secondSalaryMinor: 123_456 }).income).toBe('€1,235 / month');
    expect(describeIt({ secondSalaryMinor: 0 }).income).toBe('€0 / month');
  });

  it('has no bar until the person sets a target', () => {
    expect(describeIt({ target: null }).target).toBeNull();
  });

  it('draws one bar toward the target the person chose', () => {
    expect(describeIt().target).toEqual({
      label: '€2,500 / month',
      fill: 0.4,
      summary: '€1,000 / month of your €2,500 / month target',
      reached: false,
      // What is missing, each month and as capital (rounded up to the nearest hundred), not the whole sum
      note: expect.stringMatching(/^€1,500 a month to go: about €[\d,]+00 more in your portfolio\.$/),
    });
  });

  it('says so when the target is reached', () => {
    const { target } = describeIt({ target: { monthlyMinor: 250_000, progress: 1, reached: true, capitalNeededMinor: 50_000_000 } });
    expect(target).toMatchObject({ fill: 1, reached: true, note: 'Target reached.' });
  });

  it.each([
    [1, 'Would cover the €300 a month your utilities and subscriptions cost in Madrid.'],
    [2, 'Would cover the €900 a month your rent costs in Madrid.'],
    [3, 'Would cover the €1,500 a month you spend on fixed costs in Madrid.'],
  ] as const)('says which monthly cost it would cover, and where (milestone %i)', (reachedMilestone, covers) => {
    expect(describeSecondSalary(makeSecondSalary({ reachedMilestone }), 'en-US', translateEnglish, 'Madrid').covers).toBe(covers);
  });

  it('says the yearly return the figure assumes, and that it is an estimate', () => {
    expect(describeIt().assumption).toBe('Assumes 4% a year, before tax. An estimate, not a promise.');
  });

  it('says how far the nearest cost is when none is covered', () => {
    const milestones = makeSecondSalary().milestones.map((milestone) => ({ ...milestone, reached: false, progress: milestone.id === 1 ? 0.456 : 0.1 }));
    expect(describeIt({ reachedMilestone: null, milestones }).covers).toBe('45% of the way to covering your utilities & subscriptions.');
  });

  it('encourages the first step instead of showing 0%', () => {
    const milestones = makeSecondSalary().milestones.map((milestone) => ({ ...milestone, reached: false, progress: 0 }));
    expect(describeIt({ reachedMilestone: null, milestones }).covers).toBe('Every euro you add moves you toward covering your utilities & subscriptions.');
  });

  it('never rounds an unreached cost up to 100%', () => {
    const milestones = makeSecondSalary().milestones.map((milestone) => ({ ...milestone, reached: false, progress: 0.9996 }));
    expect(describeIt({ reachedMilestone: null, milestones }).covers).toMatch(/^99% /);
  });

  it.each([
    ['NO_CURRENT_PHASE', 'Add the place you live now to see what your second salary covers.'],
    ['NO_COSTS', 'Add your monthly costs to see what your second salary covers.'],
    ['CURRENCY_MISMATCH', 'Your costs are in another currency than your portfolio, so they cannot be compared yet.'],
  ] as const)('explains the gap %s instead of guessing', (gap, covers) => {
    expect(describeIt({ gap, milestones: [], reachedMilestone: null }).covers).toBe(covers);
  });
});
