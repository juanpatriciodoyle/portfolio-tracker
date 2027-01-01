import { describe, it, expect } from 'vitest';
import { buildHoldingRows, sortHoldingRows } from '../holdingsRows';
import { makePosition, makeSoldHolding } from '../../test/fixtures';

const apple = makePosition({ id: 'p1', assetClass: 'Equity', costPerShare: 180, currentPrice: 220 });
const bitcoin = makePosition({
  id: 'p2',
  symbol: 'BTC',
  name: 'Bitcoin',
  assetClass: 'Cryptocurrency',
  region: 'Global',
  sector: 'Crypto',
  quantity: 0.5,
  investedAmount: 30000,
  costPerShare: 60000,
  currentPrice: 65000,
  currentValue: 32500,
  holdingDays: 800,
  annualisedReturnPercent: 3.72,
});
const tesla = makeSoldHolding();
const netWorth = 34700;
const build = (over: Partial<Parameters<typeof buildHoldingRows>[0]> = {}) =>
  buildHoldingRows({ positions: [apple, bitcoin], soldAssets: [tesla], netWorth, showClosed: false, isRealInflationMode: false, ...over });

describe('buildHoldingRows', () => {
  it('turns an open position into the figures the table shows', () => {
    const row = build()[0];
    expect(row).toMatchObject({
      id: 'pos-p1',
      name: 'Apple Inc.',
      symbol: 'AAPL',
      isOpen: true,
      units: 10,
      heldDays: 120,
      paid: 1800,
      paidPerShare: 180,
      value: 2200,
      pricePerShare: 220,
      profit: 400,
    });
    expect(row.profitPercent).toBeCloseTo(22.22, 2);
    expect(row.share).toBeCloseTo((2200 / 34700) * 100, 6);
  });

  it('reads older class words as the class on the one list, and Crypto is never a sector', () => {
    const [, btc] = build();
    expect(build()[0].assetClass).toBe('Stock');
    expect(btc.assetClass).toBe('Crypto');
    expect(btc.sector).toBe('');
  });

  it('shows the yearly return the server gives, and none where it gives none', () => {
    expect(build().map((row) => row.yearlyReturn)).toEqual([null, 3.72]);
  });

  it('holds back sold holdings until they are asked for', () => {
    expect(build().map((row) => row.symbol)).toEqual(['AAPL', 'BTC']);
    expect(build({ showClosed: true }).map((row) => row.symbol)).toEqual(['AAPL', 'BTC', 'TSLA']);
  });

  it('shows a sold holding once, as sold, with what it brought back and no unit or share figures', () => {
    const sold = build({ showClosed: true })[2];
    expect(sold).toMatchObject({ id: 'sold-s1', name: 'TSLA', symbol: 'TSLA', isOpen: false, units: 0, heldDays: 1, paid: 1000, value: 1250, profit: 250, profitPercent: 25, share: 0, yearlyReturn: null });
  });

  it('uses the inflation-adjusted profit of a sold holding when asked', () => {
    const sold = build({ showClosed: true, isRealInflationMode: true })[2];
    expect(sold.profit).toBe(225);
    expect(sold.profitPercent).toBeCloseTo(22.5, 6);
  });

  it('has no share of a portfolio worth nothing, and no percent of nothing paid', () => {
    const [row] = build({ netWorth: 0, positions: [{ ...apple, investedAmount: 0, quantity: 0, costPerShare: 0 }] });
    expect(row.share).toBe(0);
    expect(row.profitPercent).toBe(0);
    expect(row.paidPerShare).toBe(0);
  });
});

describe('sortHoldingRows', () => {
  const rows = () => build({ showClosed: true });

  it('sorts by name, ascending or descending', () => {
    expect(sortHoldingRows(rows(), 'name', 'asc').map((r) => r.name)).toEqual(['Apple Inc.', 'Bitcoin', 'TSLA']);
    expect(sortHoldingRows(rows(), 'name', 'desc').map((r) => r.name)).toEqual(['TSLA', 'Bitcoin', 'Apple Inc.']);
  });

  it('sorts by a number', () => {
    expect(sortHoldingRows(rows(), 'value', 'desc').map((r) => r.symbol)).toEqual(['BTC', 'AAPL', 'TSLA']);
    expect(sortHoldingRows(rows(), 'profit', 'asc').map((r) => r.symbol)).toEqual(['TSLA', 'AAPL', 'BTC']);
    expect(sortHoldingRows(rows(), 'held', 'desc').map((r) => r.symbol)).toEqual(['BTC', 'AAPL', 'TSLA']);
  });

  it('keeps holdings with no yearly return last, whichever way it sorts', () => {
    expect(sortHoldingRows(rows(), 'yearlyReturn', 'desc').map((r) => r.symbol)[0]).toBe('BTC');
    expect(sortHoldingRows(rows(), 'yearlyReturn', 'asc').map((r) => r.symbol)[0]).toBe('BTC');
  });

  it('does not change the list it was given', () => {
    const original = rows();
    sortHoldingRows(original, 'value', 'asc');
    expect(original.map((r) => r.symbol)).toEqual(['AAPL', 'BTC', 'TSLA']);
  });
});
