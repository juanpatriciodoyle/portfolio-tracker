import { inCurrency, type PhaseSnapshot } from '../domain/phaseComparison';

const zeroes = {
  RENT: 0,
  ELECTRICITY: 0,
  GAS: 0,
  WATER: 0,
  HEATING_COOLING: 0,
  INTERNET: 0,
  PHONE: 0,
  SUBSCRIPTIONS: 0,
  TAXES: 0,
  OTHER: 0,
};

const snapshot = (overrides: Partial<PhaseSnapshot> = {}): PhaseSnapshot => ({
  currency: 'EUR',
  monthlyIncomeMinor: 300000,
  monthlyFixedCostsMinor: 150000,
  savingsCapacityMinor: 150000,
  fixedCostsByCategoryMinor: { ...zeroes, RENT: 120000, ELECTRICITY: 30000 },
  ...overrides,
});

describe('a phase’s monthly figures in another currency', () => {
  // One unit of each currency, valued in a common reference currency.
  const fx = { EUR: 1, USD: 0.9, JPY: 0.0061 };

  it('leaves figures already in that currency as they are, and needs no rate for it, even a broken one', () => {
    expect(inCurrency(snapshot(), 'EUR')).toEqual(snapshot());
    expect(inCurrency(snapshot(), 'EUR', { EUR: Number.NaN })).toEqual(snapshot());
  });

  it('converts every monthly figure and every category, each rounded once', () => {
    expect(inCurrency(snapshot(), 'USD', fx)).toEqual({
      currency: 'USD',
      monthlyIncomeMinor: 333333,
      monthlyFixedCostsMinor: 166667,
      savingsCapacityMinor: 166667,
      fixedCostsByCategoryMinor: { ...zeroes, RENT: 133333, ELECTRICITY: 33333 },
    });
  });

  it('counts each currency’s own decimals: yen have none', () => {
    const yen = snapshot({ currency: 'JPY', monthlyIncomeMinor: 400000 });

    expect(inCurrency(yen, 'EUR', fx)?.monthlyIncomeMinor).toBe(244000); // ¥400,000 is €2,440
    expect(inCurrency(snapshot(), 'JPY', fx)?.monthlyIncomeMinor).toBe(491803); // €3,000 is ¥491,803
  });

  it('keeps a shortfall a shortfall', () => {
    expect(inCurrency(snapshot({ savingsCapacityMinor: -45000 }), 'USD', fx)?.savingsCapacityMinor).toBe(-50000);
  });

  it.each([undefined, 0, -1, Number.NaN, Number.POSITIVE_INFINITY])('gives nothing when the rate it needs is %p', (rate) => {
    const rates: Record<string, number> = rate === undefined ? { EUR: 1 } : { EUR: 1, USD: rate };

    expect(inCurrency(snapshot(), 'USD', rates)).toBeNull();
    expect(inCurrency(snapshot({ currency: 'USD' }), 'EUR', rates)).toBeNull();
  });

  it('only checks the rates it actually uses', () => {
    expect(inCurrency(snapshot(), 'USD', { ...fx, XXX: -5 })).not.toBeNull();
  });

  it('does not change what it was given', () => {
    const given = Object.freeze(snapshot({ fixedCostsByCategoryMinor: Object.freeze({ ...zeroes, RENT: 120000 }) }));

    expect(() => inCurrency(given, 'USD', fx)).not.toThrow();
    expect(given.fixedCostsByCategoryMinor.RENT).toBe(120000);
  });
});
