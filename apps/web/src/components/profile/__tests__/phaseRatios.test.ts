import { describe, expect, it } from 'vitest';
import { makeEntry } from '../../../test/fixtures';
import { burnRateMinor, incomeFigures, incomeViewsDiffer } from '../phaseRatios';

describe('incomeFigures', () => {
  const entry = makeEntry({
    monthlyIncomeMinor: 400000,
    savingsCapacityMinor: 250000,
    savingsRate: 0.625,
    averageMonthlyIncomeMinor: 300000,
    averageSavingsCapacityMinor: 150000,
    averageSavingsRate: 0.5,
  });

  it('reads the income of today for the current rate', () => {
    expect(incomeFigures(entry, 'current')).toEqual({ incomeMinor: 400000, savingsCapacityMinor: 250000, savingsRate: 0.625 });
  });

  it('reads the average month of the stay for the phase average', () => {
    expect(incomeFigures(entry, 'average')).toEqual({ incomeMinor: 300000, savingsCapacityMinor: 150000, savingsRate: 0.5 });
  });
});

describe('burnRateMinor', () => {
  it('is what the fixed costs take each month when nothing comes in', () => {
    expect(burnRateMinor({ incomeMinor: 0, savingsCapacityMinor: -150000, savingsRate: null })).toBe(150000);
  });

  it('is null with income, even when it is not enough', () => {
    expect(burnRateMinor({ incomeMinor: 100000, savingsCapacityMinor: -50000, savingsRate: -0.5 })).toBeNull();
  });

  it('is null with neither income nor costs', () => {
    expect(burnRateMinor({ incomeMinor: 0, savingsCapacityMinor: 0, savingsRate: null })).toBeNull();
  });
});

describe('incomeViewsDiffer', () => {
  it('is true when the average month of the stay is not what is paid today', () => {
    expect(incomeViewsDiffer(makeEntry({ monthlyIncomeMinor: 340000, averageMonthlyIncomeMinor: 316000 }))).toBe(true);
  });

  it('is false for steady income, where both views would say the same', () => {
    expect(incomeViewsDiffer(makeEntry({ monthlyIncomeMinor: 340000, averageMonthlyIncomeMinor: 340000 }))).toBe(false);
  });

  it('ignores the rounding left over from dividing by days', () => {
    expect(incomeViewsDiffer(makeEntry({ monthlyIncomeMinor: 340000, averageMonthlyIncomeMinor: 339998 }))).toBe(false);
  });

  it('is false with no income at all', () => {
    expect(incomeViewsDiffer(makeEntry({ monthlyIncomeMinor: 0, averageMonthlyIncomeMinor: 0 }))).toBe(false);
  });
});
