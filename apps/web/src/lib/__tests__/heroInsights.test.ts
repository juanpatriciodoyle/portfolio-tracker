import { describe, it, expect } from 'vitest';
import type { PortfolioHistoryResponse } from '../../contracts';
import { translatorFor } from '../../i18n/translate';
import { heroInsights, type HeroInsightsInput } from '../heroInsights';

const position = (symbol: string, invested: number, value: number, holdingDays: number) => ({
  id: symbol,
  symbol,
  name: symbol,
  assetClass: 'Stock',
  region: 'US',
  sector: 'Technology',
  quantity: 1,
  investedAmount: invested,
  currentValue: value,
  holdingDays,
});

const emptyHistory: PortfolioHistoryResponse = { realFrom: null, points: [] };

const input = (overrides: Partial<HeroInsightsInput> = {}): HeroInsightsInput => ({
  positions: [position('Apple', 1000, 2500, 500), position('Vanguard', 1000, 1800, 400), position('Nvidia', 3000, 1000, 100)],
  soldAssets: [],
  totalProfit: 300,
  pricesAvailable: true,
  history: emptyHistory,
  isRealInflationMode: false,
  currency: 'EUR',
  locale: 'en-US',
  t: translatorFor('en'),
  today: new Date('2026-11-24T10:00:00Z'),
  ...overrides,
});

describe('heroInsights', () => {
  it('tells what drove the profit, in plain words', () => {
    expect(heroInsights(input())).toBe('Apple and Vanguard made €2,300. Nvidia is down €2,000.');
  });

  it('writes the names the way the language joins them', () => {
    const story = heroInsights(input({ locale: 'es-AR', t: translatorFor('es-AR') }));
    expect(story).toContain('Apple y Vanguard ganaron');
  });

  it('has no story while the inflation switch is on: the holdings are not adjusted, the hero is', () => {
    expect(heroInsights(input({ isRealInflationMode: true }))).toBeNull();
  });

  it('has no story without live prices', () => {
    expect(heroInsights(input({ pricesAvailable: false }))).toBeNull();
  });

  it('adds the world index only when the readings reach back a year', () => {
    const point = (value: number, benchmark: number) => ({
      date_time: '2026-11-24T00:00:00Z',
      portfolio_value_in_reporting_currency: value,
      cumulative_cost_in_reporting_currency: 5000,
      cashflow_in_reporting_currency: 0,
      benchmark_value_in_reporting_currency: benchmark,
    });
    const withYear = heroInsights(input({ history: { realFrom: '2025-11-01', points: [point(5300, 5000)] } }));
    expect(withYear).toContain('would be worth €300 less today, before fees and tax.');
    const withMonth = heroInsights(input({ history: { realFrom: '2026-10-01', points: [point(5300, 5000)] } }));
    expect(withMonth).not.toContain('index');
  });
});
