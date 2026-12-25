import { PortfolioService } from '../application/portfolioService';
import type { PriceProvider } from '../application/ports';
import { REFERENCE_EUR_RATES } from '../infrastructure/fx/referenceFxRates';
import { demoSnapshotHistory } from '../domain/demoHistory';
import { DEMO_CURRENCY, DEMO_LEDGER, DEMO_POSITIONS, DEMO_REALIZED_GAINS, DEMO_REFERENCE_INDEX, DEMO_REFERENCE_PRICES } from '../domain/demoPortfolio';
import { WORLD_INDEX_SYMBOL } from '../domain/portfolioSnapshots';
import { flatInflation, InMemoryPortfolioRepository, InMemorySnapshotRepository } from './support/inMemoryPortfolio';

describe('the demo portfolio is one story', () => {
  const unitsOf = (symbol: string) =>
    DEMO_LEDGER.filter((entry) => entry.symbol === symbol).reduce((sum, entry) => sum + (entry.type === 'BOUGHT' ? entry.quantity : entry.type === 'SOLD' ? -entry.quantity : 0), 0);

  it('holds what was bought less what was sold, with a reference price for each', () => {
    const traded = new Set(DEMO_LEDGER.filter((entry) => entry.type === 'BOUGHT').map((entry) => entry.symbol));
    expect([...traded].sort()).toEqual(DEMO_POSITIONS.map((position) => position.symbol).sort());
    for (const position of DEMO_POSITIONS) {
      expect(position.quantity).toBeCloseTo(unitsOf(position.symbol), 9);
      expect(DEMO_REFERENCE_PRICES[position.symbol]).toBeGreaterThan(0);
    }
  });

  it('has a closed sale for every sale in the ledger, one at a profit and one at a loss', () => {
    expect(DEMO_REALIZED_GAINS).toHaveLength(DEMO_LEDGER.filter((entry) => entry.type === 'SOLD').length);
    expect(DEMO_REALIZED_GAINS.some((gain) => gain.realizedPnl > 0)).toBe(true);
    expect(DEMO_REALIZED_GAINS.some((gain) => gain.realizedPnl < 0)).toBe(true);
  });

  it('keeps one holding under what it cost, so the story has a loser to name', () => {
    expect(DEMO_POSITIONS.some((position) => position.quantity * DEMO_REFERENCE_PRICES[position.symbol] < position.investedAmount)).toBe(true);
  });
});

describe('the demo history agrees with the live figures', () => {
  const GUEST = 'guest';
  const TODAY = new Date('2026-11-24T10:00:00Z');

  async function liveAndHistory() {
    const repository = new InMemoryPortfolioRepository();
    repository.addOwner({ id: GUEST, country: 'Spain', baseCurrency: DEMO_CURRENCY });
    const quotes: Record<string, number> = { ...DEMO_REFERENCE_PRICES, [WORLD_INDEX_SYMBOL]: DEMO_REFERENCE_INDEX.endPrice };
    const prices: PriceProvider = { pricesFor: async (symbols) => new Map(symbols.flatMap((symbol) => (quotes[symbol] === undefined ? [] : [[symbol.toUpperCase(), quotes[symbol]] as [string, number]]))) };
    const service = new PortfolioService({
      repository,
      snapshots: new InMemorySnapshotRepository(),
      prices,
      inflation: flatInflation(0),
      eurValue: REFERENCE_EUR_RATES,
      now: () => TODAY,
    });
    for (const entry of DEMO_LEDGER) {
      await service.recordTransaction({
        userId: GUEST,
        type: entry.type,
        symbol: entry.symbol,
        name: entry.name,
        assetClass: entry.assetClass,
        region: entry.region,
        sector: entry.sector,
        quantity: entry.quantity,
        amount: entry.amount,
        fee: entry.fee,
        currency: entry.currency,
        notes: entry.notes,
        date: entry.date.toISOString(),
        paidWithCash: entry.paidWithCash,
      });
    }
    const overview = await service.overview(GUEST);
    const seeded = demoSnapshotHistory({
      ledger: DEMO_LEDGER,
      currency: DEMO_CURRENCY,
      eurValue: REFERENCE_EUR_RATES,
      endDay: '2026-11-23',
      endPrices: DEMO_REFERENCE_PRICES,
      indexEndPrice: DEMO_REFERENCE_INDEX.endPrice,
    });
    return { overview, seeded, history: await service.history(GUEST), positions: await repository.positions(GUEST), gains: await repository.realizedGains(GUEST) };
  }

  it('ends on the same net worth, cash and money put in as the hero', async () => {
    const { overview, seeded } = await liveAndHistory();
    const last = seeded[seeded.length - 1];
    expect(last.totalValue).toBeCloseTo(overview.netWorth, 1);
    expect(last.cash).toBeCloseTo(overview.cashBalance, 1);
    expect(last.moneyPutIn).toBeCloseTo(overview.moneyPutIn, 1);
    expect(last.holdingsValue).toBeCloseTo(overview.openMarketValue, 1);
  });

  // The guest's positions and sales are written straight to the tables: they must be what recording the ledger would give.
  it('writes the positions and sales that recording the transactions one by one would have made', async () => {
    const { positions, gains } = await liveAndHistory();
    const held = (rows: readonly { symbol: string; quantity: number; investedAmount: number }[]) =>
      rows.map(({ symbol, quantity, investedAmount }) => [symbol, quantity.toFixed(6), investedAmount.toFixed(2)]).sort();
    const closed = (rows: readonly { symbol: string; realizedPnl: number }[]) => rows.map(({ symbol, realizedPnl }) => [symbol, realizedPnl.toFixed(2)]).sort();

    expect(held(positions)).toEqual(held(DEMO_POSITIONS));
    expect(closed(gains)).toEqual(closed(DEMO_REALIZED_GAINS));
  });

  it('adds up: what it is worth less what was put in is the total profit', async () => {
    const { overview } = await liveAndHistory();

    expect(overview.netWorth - overview.moneyPutIn).toBeCloseTo(overview.totalProfit, 6);
  });

  it('keeps cash from ever being negative along the way', () => {
    const seeded = demoSnapshotHistory({
      ledger: DEMO_LEDGER,
      currency: DEMO_CURRENCY,
      eurValue: REFERENCE_EUR_RATES,
      endDay: '2026-11-23',
      endPrices: DEMO_REFERENCE_PRICES,
      indexEndPrice: DEMO_REFERENCE_INDEX.endPrice,
    });
    expect(Math.min(...seeded.map((snapshot) => snapshot.cash))).toBeGreaterThanOrEqual(0);
  });
});
