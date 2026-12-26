import type { PrismaClient } from '@prisma/client';
import { InflationService } from '../application/inflationService';
import { PortfolioService } from '../application/portfolioService';
import type { PriceProvider } from '../application/ports';
import { inflationCountryOf } from '../domain/inflation';
import { errorName, log } from '../lib/logger';
import type { PortfolioRouterDeps } from '../routes/portfolio';
import { REFERENCE_EUR_RATES } from './fx/referenceFxRates';
import { OecdInflationSource } from './inflation/oecdInflation';
import { PrismaMonthlyInflationStore } from './inflation/prismaMonthlyInflationStore';
import { marketPrices } from './market/marketPrices';
import type { PortfolioSeal } from './portfolioSeal';
import { PrismaPortfolioRepository } from './prismaPortfolioRepository';
import { PrismaSnapshotRepository } from './prismaSnapshotRepository';
import { syncCountryInflationHistory } from './worldBankInflationRates';

/** The published price figures: the World Bank's years, OECD's months. */
export function createInflationService(prisma: PrismaClient): InflationService {
  return new InflationService({
    annualRates: syncCountryInflationHistory,
    monthly: new OecdInflationSource(),
    store: new PrismaMonthlyInflationStore(prisma),
    now: () => new Date(),
    onFailure: (error) => log.warn('inflation_unread', { error: errorName(error) }),
  });
}

/** The portfolio use cases wired to the database, the market and the inflation history. */
export function createPortfolioService(prisma: PrismaClient, seal: PortfolioSeal, prices: PriceProvider = marketPrices, inflation: InflationService = createInflationService(prisma)): PortfolioService {
  return new PortfolioService({
    repository: new PrismaPortfolioRepository(prisma, seal),
    snapshots: new PrismaSnapshotRepository(prisma, seal),
    prices,
    inflation,
    eurValue: REFERENCE_EUR_RATES,
    now: () => new Date(),
  });
}

/** Connects the portfolio routes to the use cases and the database. */
export function createPrismaPortfolioDeps(prisma: PrismaClient, portfolio: PortfolioService, seal: PortfolioSeal, inflation: InflationService): PortfolioRouterDeps {
  const ledger = new PrismaPortfolioRepository(prisma, seal);

  /** The person's country and the inflation their figures speak of: their own rate if they typed one, else the published one. */
  const inflationOf = async (user: { country: string; annualInflationRate: number; inflationRateTyped: boolean }) => {
    const publishedInflation = await inflation.latest(user.country);
    return {
      country: inflationCountryOf(user.country) ?? user.country,
      // Left out while neither is known: no stand-in is ever shown as a country's inflation.
      annualInflationRate: user.inflationRateTyped ? user.annualInflationRate : publishedInflation?.percent,
      inflationRateTyped: user.inflationRateTyped,
      publishedInflation,
    };
  };

  return {
    overview: async (userId) => {
      const overview = await portfolio.overview(userId);
      const user = await prisma.user.findUnique({ where: { id: userId } });
      return user ? { ...overview, ...(await inflationOf(user)) } : overview;
    },
    history: (userId) => portfolio.history(userId),
    // Newest first
    listTransactions: async (userId) => (await ledger.transactions(userId)).reverse(),
    recordTransaction: (command) => portfolio.recordTransaction(command),
    updateTransaction: (command) => portfolio.updateTransaction(command),
    deleteTransaction: (command) => portfolio.deleteTransaction(command),
    getSettings: async (userId) => {
      const user = await prisma.user.findUnique({ where: { id: userId } });
      return user && { baseCurrency: user.baseCurrency, ...(await inflationOf(user)), cashBalance: await portfolio.cashBalance(userId) };
    },
    updateSettings: async (userId, { annualInflationRate, ...change }) => {
      // A number is the person's own rate from now on; null goes back to the published one; absent leaves it be.
      const rate = annualInflationRate === undefined ? {} : annualInflationRate === null ? { inflationRateTyped: false } : { annualInflationRate, inflationRateTyped: true };
      const updated = await prisma.user.update({ where: { id: userId }, data: { ...change, ...rate } });
      return { baseCurrency: updated.baseCurrency, ...(await inflationOf(updated)) };
    },
    syncInflation: async (country) => {
      await inflation.refresh();
      return inflation.latest(country);
    },
    publishedInflation: () => inflation.published(),
  };
}
