import { describe, expect, it } from 'vitest';
import type { PhaseComparisonResponse } from '../../../contracts';
import { translatorFor } from '../../../i18n/translate';
import { makeEntry } from '../../../test/fixtures';
import { buildComparisonTable, describeConversion, homeNames, inAnswerCurrency, relativeSpread, SIGNIFICANT_DIFFERENCE, yearsOf } from '../comparisonTable';

type Answer = Extract<PhaseComparisonResponse, { comparable: true }>;

const lisbon = makeEntry({ phaseId: 'p2', city: 'Lisbon', countryCode: 'PT', startDate: '2020-01-01', endDate: '2022-08-31', status: 'past', monthlyFixedCostsMinor: 125000 });
const madrid = makeEntry({ phaseId: 'p1', city: 'Madrid', countryCode: 'ES', startDate: '2022-09-01' });

const rowsOf = (...entries: Parameters<typeof buildComparisonTable>[0]) => buildComparisonTable(entries, 'en-GB');
const textsOf = (cells: ReturnType<typeof rowsOf>['rows'][number]['cells']) => cells.map((cell) => cell.text);

describe('relativeSpread', () => {
  it('is the gap as a share of the largest figure', () => {
    expect(relativeSpread([100, 50])).toBe(0.5);
    expect(relativeSpread([-100, 100])).toBe(2);
  });

  it('is zero for equal figures, zeros and single values', () => {
    expect(relativeSpread([7, 7, 7])).toBe(0);
    expect(relativeSpread([0, 0])).toBe(0);
    expect(relativeSpread([5])).toBe(0);
    expect(relativeSpread([])).toBe(0);
  });
});

describe('yearsOf', () => {
  it('gives the years a home was lived in', () => {
    expect(yearsOf(lisbon)).toBe('2020 – 2022');
    expect(yearsOf(madrid)).toBe('2022 – now');
  });

  it('says one year once, and an upcoming home with no end as open', () => {
    expect(yearsOf({ ...lisbon, startDate: '2021-02-01', endDate: '2021-11-30' })).toBe('2021');
    expect(yearsOf({ ...madrid, startDate: '2027-01-01', status: 'upcoming' })).toBe('2027 – open');
    expect(yearsOf(madrid, translatorFor('es-AR'))).toBe('2022 – hoy');
  });
});

describe('homeNames', () => {
  it('tells two homes in one city apart by the year each began', () => {
    expect(homeNames([madrid, lisbon])).toEqual(['Madrid', 'Lisbon']);
    expect(homeNames([madrid, { ...lisbon, city: 'Madrid' }])).toEqual(['Madrid (2022)', 'Madrid (2020)']);
  });
});

describe('buildComparisonTable', () => {
  it('orders columns by start date and names homes by flag, city and years only', () => {
    const { columns } = rowsOf(madrid, lisbon);

    expect(columns).toEqual([
      { phaseId: 'p2', flag: '🇵🇹', city: 'Lisbon', years: '2020 – 2022' },
      { phaseId: 'p1', flag: '🇪🇸', city: 'Madrid', years: '2022 – now' },
    ]);
  });

  it('keeps only rows that differ by more than 5% and counts the rest', () => {
    const { rows, hiddenRows } = rowsOf(lisbon, madrid);

    expect(rows.map((row) => row.key)).toEqual(['fixed-costs']);
    expect(textsOf(rows[0].cells)).toEqual(['€1,250', '€1,500']);
    expect(hiddenRows).toBe(8); // income, left over, saved and the five categories that are alike
  });

  it('treats exactly 5% as not different enough', () => {
    const other = makeEntry({ phaseId: 'p3', startDate: '2021-01-01', monthlyIncomeMinor: 320000 * (1 - SIGNIFICANT_DIFFERENCE) });

    expect(rowsOf(madrid, other).rows.map((row) => row.key)).not.toContain('income');
    expect(rowsOf(madrid, { ...other, monthlyIncomeMinor: 320000 * 0.94 }).rows.map((row) => row.key)).toContain('income');
  });

  it('shows a category one home has and the other lacks, and hides one neither has', () => {
    const withGas = makeEntry({ phaseId: 'p3', startDate: '2021-01-01', fixedCostsByCategoryMinor: { ...madrid.fixedCostsByCategoryMinor, GAS: 4000 } });
    const keys = rowsOf(madrid, withGas).rows.map((row) => row.key);

    expect(keys).toContain('GAS');
    expect(keys).not.toContain('PHONE');
  });

  it('skips a savings rate a home does not have rather than treating it as zero', () => {
    const noIncome = makeEntry({ phaseId: 'p3', startDate: '2021-01-01', savingsRate: null });
    const saved = rowsOf(madrid, noIncome).rows.find((row) => row.key === 'saved');

    expect(saved).toBeUndefined();
    expect(rowsOf(madrid, noIncome).hiddenRows).toBeGreaterThan(0);
  });

  it('shows a dash for a missing rate when others differ', () => {
    const rich = makeEntry({ phaseId: 'p3', startDate: '2021-01-01', savingsRate: 0.2 });
    const noIncome = makeEntry({ phaseId: 'p4', startDate: '2022-01-01', savingsRate: null });

    expect(textsOf(rowsOf(madrid, rich, noIncome).rows.find((row) => row.key === 'saved')!.cells)).toEqual(['20%', '—', '53%']);
  });

  it('has no rows when the homes are alike', () => {
    expect(rowsOf(madrid, { ...madrid, phaseId: 'p9' }).rows).toEqual([]);
  });
});

describe('buildComparisonTable: the bar under each amount', () => {
  const porto = makeEntry({ phaseId: 'p5', city: 'Porto', countryCode: 'PT', startDate: '2017-01-01', monthlyFixedCostsMinor: 75000 });

  it('is scaled to the largest amount in its row, among three homes or more', () => {
    const [fixedCosts] = rowsOf(lisbon, madrid, porto).rows;

    expect(fixedCosts.cells[0].fill).toBe(50);
    expect(fixedCosts.cells[1].fill).toBeCloseTo(83.33, 1);
    expect(fixedCosts.cells[2].fill).toBe(100);
  });

  it('measures a shortfall by its size', () => {
    const rows = rowsOf({ ...lisbon, savingsCapacityMinor: -60000 }, { ...madrid, savingsCapacityMinor: 30000 }, { ...porto, savingsCapacityMinor: 60000 }).rows;

    expect(rows.find((row) => row.key === 'left-over')?.cells.map((cell) => cell.fill)).toEqual([100, 100, 50]);
  });

  it('is not drawn between two homes, where the difference says it', () => {
    const cells = rowsOf(lisbon, madrid).rows.flatMap((row) => row.cells);

    expect(cells.length).toBeGreaterThan(0);
    expect(cells.filter((cell) => cell.fill !== null)).toEqual([]);
  });

  it('is empty for an amount known to be nothing, and absent where nothing was recorded', () => {
    const owned = makeEntry({ phaseId: 'p3', startDate: '2021-01-01', savingsRate: null, fixedCostsByCategoryMinor: { ...madrid.fixedCostsByCategoryMinor, RENT: 0, INTERNET: 0 } });
    const free = makeEntry({
      phaseId: 'p4',
      startDate: '2023-01-01',
      savingsRate: 0.2,
      fixedCostsByCategoryMinor: { ...madrid.fixedCostsByCategoryMinor, INTERNET: 0 },
      costBasisByCategory: { ...madrid.costBasisByCategory, INTERNET: { basis: 'DECLARED', billCount: 0 } },
    });
    const { rows } = buildComparisonTable([owned, madrid, free], 'en-GB', undefined, (phaseId) => (phaseId === 'p3' ? 'OWN' : 'RENT'));
    const cellsOf = (key: string) => rows.find((row) => row.key === key)!.cells;

    expect(cellsOf('RENT')[0]).toEqual({ text: 'No rent', fill: null });
    expect(cellsOf('INTERNET')[0]).toEqual({ text: 'Not added', fill: null });
    expect(cellsOf('INTERNET')[2]).toEqual({ text: '€0', fill: 0 });
    expect(cellsOf('saved')[0]).toEqual({ text: '—', fill: null });
  });
});

describe('buildComparisonTable with the currency said once', () => {
  // The app's English is en-US, which writes a million as "M".
  const bare = (...entries: Parameters<typeof buildComparisonTable>[0]) => buildComparisonTable(entries, 'en-US', undefined, undefined, true);

  it('writes amounts without it, for a table that names it above', () => {
    const [fixedCosts] = bare(lisbon, madrid).rows;

    expect(textsOf(fixedCosts.cells)).toEqual(['1,250', '1,500']);
    expect(fixedCosts.difference).toBe('+250');
  });

  it('shortens only what four narrow columns cannot hold', () => {
    const home = (phaseId: string, startDate: string, monthlyFixedCostsMinor: number) => makeEntry({ phaseId, startDate, currency: 'ARS', monthlyFixedCostsMinor });
    const four = [home('a', '2018-01-01', 1250000000), home('b', '2019-01-01', 999999900), home('c', '2020-01-01', 680000000), home('d', '2021-01-01', 100000)];
    const fixedCosts = (entries: typeof four) => textsOf(bare(...entries).rows.find((row) => row.key === 'fixed-costs')!.cells);

    expect(fixedCosts(four)).toEqual(['12.5M', '9,999,999', '6,800,000', '1,000']);
    expect(fixedCosts(four.slice(0, 3))).toEqual(['12,500,000', '9,999,999', '6,800,000']);
  });
});

describe('buildComparisonTable: the answer first', () => {
  const lessLeft = { ...lisbon, savingsCapacityMinor: 158200 };

  it('says in one sentence where more is left, and by how much', () => {
    expect(rowsOf(lessLeft, madrid).summary).toBe('€118 more left each month in Madrid than in Lisbon.');
    expect(rowsOf(madrid, { ...madrid, phaseId: 'p9', city: 'Lisbon', startDate: '2020-01-01' }).summary).toBe('Lisbon and Madrid leave the same each month.');
  });

  it('says less short when neither home leaves anything, and tells two homes of one city apart', () => {
    expect(rowsOf({ ...lessLeft, savingsCapacityMinor: -30000 }, { ...madrid, savingsCapacityMinor: -10000 }).summary).toBe('€200 less short each month in Madrid than in Lisbon.');
    expect(rowsOf({ ...lessLeft, city: 'Madrid' }, madrid).summary).toBe('€118 more left each month in Madrid (2022) than in Madrid (2020).');
  });

  it('names the home that leaves the most among three, with no difference column', () => {
    const table = rowsOf(lessLeft, madrid, { ...lisbon, phaseId: 'p3', city: 'Porto', startDate: '2021-01-01', savingsCapacityMinor: 100000 });

    expect(table.summary).toBe('Madrid leaves the most each month: €1,700.');
    expect(table.rows.every((row) => row.difference === null)).toBe(true);
  });

  it('gives the later home minus the earlier one for two, and a share in points', () => {
    const rows = rowsOf(madrid, { ...lisbon, savingsRate: 0.4 }).rows;

    expect(rows.find((row) => row.key === 'fixed-costs')?.difference).toBe('+€250');
    expect(rows.find((row) => row.key === 'saved')?.difference).toBe('+13 pts');
  });

  it('works out no difference against a cost that was never recorded', () => {
    const owned = makeEntry({ phaseId: 'p3', startDate: '2021-01-01', fixedCostsByCategoryMinor: { ...madrid.fixedCostsByCategoryMinor, RENT: 0 } });
    const { rows } = buildComparisonTable([owned, madrid], 'en-GB', undefined, (phaseId) => (phaseId === 'p3' ? 'OWN' : 'RENT'));

    expect(rows.find((row) => row.key === 'RENT')?.difference).toBe('—');
    expect(rows.find((row) => row.key === 'RENT')?.direction).toBeNull();
  });

  it('says which way each difference goes, so it can be coloured', () => {
    const directionsOf = (...entries: Parameters<typeof buildComparisonTable>[0]) => Object.fromEntries(rowsOf(...entries).rows.map((row) => [row.key, row.direction]));

    expect(directionsOf(lisbon, madrid)).toEqual({ 'fixed-costs': 'up' });
    expect(directionsOf(madrid, { ...lisbon, startDate: '2024-01-01' })).toEqual({ 'fixed-costs': 'down' });
    // A difference too small to be written as a point is none: "0 pts" has no direction.
    expect(directionsOf({ ...lisbon, savingsRate: 0.01 }, { ...madrid, savingsRate: 0.013 })).toEqual({ 'fixed-costs': 'up', saved: null });
  });

  it('gives no direction among three homes, which have no difference column', () => {
    const rows = rowsOf(lisbon, madrid, { ...lisbon, phaseId: 'p3', startDate: '2021-01-01', monthlyFixedCostsMinor: 75000 }).rows;

    expect(rows.length).toBeGreaterThan(0);
    expect(rows.every((row) => row.direction === null)).toBe(true);
  });
});

describe('inAnswerCurrency', () => {
  const figures = (phaseId: string, monthlyFixedCostsMinor: number) => ({
    phaseId,
    monthlyIncomeMinor: 900000,
    monthlyFixedCostsMinor,
    savingsCapacityMinor: 900000 - monthlyFixedCostsMinor,
    fixedCostsByCategoryMinor: { ...madrid.fixedCostsByCategoryMinor, RENT: monthlyFixedCostsMinor },
  });
  const answer: Answer = { comparable: true, currency: 'ARS', homes: [figures('p2', 700000), figures('p1', 800000)], rateSources: [] };

  it('puts the answer’s amounts and currency on the chosen homes, keeping everything else about them', () => {
    const [first, second] = inAnswerCurrency([lisbon, madrid], answer);

    expect(first).toEqual({ ...lisbon, ...figures('p2', 700000), currency: 'ARS' });
    expect(second).toMatchObject({ phaseId: 'p1', city: 'Madrid', currency: 'ARS', monthlyFixedCostsMinor: 800000, savingsRate: madrid.savingsRate });
  });

  it('leaves out a chosen home the answer does not cover yet, and one no longer chosen', () => {
    const porto = makeEntry({ phaseId: 'p3', city: 'Porto' });

    expect(inAnswerCurrency([porto, madrid], answer).map((entry) => entry.phaseId)).toEqual(['p1']);
  });
});

describe('describeConversion', () => {
  it('says nothing when nothing was converted', () => {
    expect(describeConversion('EUR', [])).toBeNull();
  });

  it('names the official rate for Argentine pesos', () => {
    expect(describeConversion('ARS', [{ currency: 'ARS', source: 'BCRA_OFFICIAL' }])).toBe('Amounts shown in ARS, converted at the official rate.');
  });

  it.each([
    ['ECB', 'the ECB rate'],
    ['REFERENCE', 'the approximate rate'],
  ] as const)('words the %s source for people', (source, phrase) => {
    expect(describeConversion('EUR', [{ currency: 'USD', source }])).toBe(`Amounts shown in EUR, converted at ${phrase}.`);
  });

  it('says which rate belongs to which currency when they differ, and says it once when they agree', () => {
    expect(
      describeConversion('ARS', [
        { currency: 'ARS', source: 'BCRA_OFFICIAL' },
        { currency: 'USD', source: 'ECB' },
      ])
    ).toBe('Amounts shown in ARS, converted at the official rate for ARS and the ECB rate for USD.');
    expect(
      describeConversion('EUR', [
        { currency: 'USD', source: 'ECB' },
        { currency: 'GBP', source: 'ECB' },
      ])
    ).toBe('Amounts shown in EUR, converted at the ECB rate.');
  });
});
