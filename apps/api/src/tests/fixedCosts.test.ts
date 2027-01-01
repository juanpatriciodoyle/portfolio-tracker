import { baselineSavingsCapacity } from '../domain/fixedCosts';

describe('baselineSavingsCapacity', () => {
  it('is income minus fixed costs, with the savings rate as a fraction of income', () => {
    expect(baselineSavingsCapacity({ monthlyIncomeMinor: 320000, monthlyFixedCostsMinor: 150000 })).toEqual({
      capacityMinor: 170000,
      savingsRate: 0.53125,
    });
  });

  it('is zero when income exactly covers the costs', () => {
    expect(baselineSavingsCapacity({ monthlyIncomeMinor: 100000, monthlyFixedCostsMinor: 100000 })).toEqual({
      capacityMinor: 0,
      savingsRate: 0,
    });
  });

  it('goes negative when the costs exceed income', () => {
    expect(baselineSavingsCapacity({ monthlyIncomeMinor: 100000, monthlyFixedCostsMinor: 150000 })).toEqual({
      capacityMinor: -50000,
      savingsRate: -0.5,
    });
  });

  it('has no savings rate without income', () => {
    expect(baselineSavingsCapacity({ monthlyIncomeMinor: 0, monthlyFixedCostsMinor: 80000 })).toEqual({
      capacityMinor: -80000,
      savingsRate: null,
    });
    expect(baselineSavingsCapacity({ monthlyIncomeMinor: 0, monthlyFixedCostsMinor: 0 })).toEqual({
      capacityMinor: 0,
      savingsRate: null,
    });
  });
});
