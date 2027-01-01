// GENERATED FILE: do not edit. Source of truth: apps/api/src/contracts. Run `npm run contracts:sync` at the repo root.
import { z } from 'zod';
import { INFLATION_COUNTRY_NAMES, inflationReadingSchema } from './inflation';

/** How many sectors the allocation bar draws before the rest are folded into "other". */
export const SECTOR_BAR_SEGMENTS = 5;

const breakdownLine = z.object({ name: z.string(), amount: z.number(), percentage: z.number() });

export const cashBalanceLine = z.object({
  currency: z.string(),
  balance: z.number(),
  balanceInReportingCurrency: z.number(),
  percentage: z.number(),
});
export type CashBalanceLine = z.infer<typeof cashBalanceLine>;

export const openHolding = z.object({
  id: z.string(),
  symbol: z.string(),
  name: z.string(),
  assetClass: z.string(),
  region: z.string(),
  sector: z.string(),
  quantity: z.number(),
  investedAmount: z.number(),
  costPerShare: z.number(),
  currentPrice: z.number(),
  currentValue: z.number(),
  openProfit: z.number(),
  priced: z.boolean(),
  holdingDays: z.number(),
  createdAt: z.string(),
  /** What it earns in a typical year; null before a full year. */
  annualisedReturnPercent: z.number().nullable(),
});
export type OpenHolding = z.infer<typeof openHolding>;

export const soldHolding = z.object({
  id: z.string(),
  symbol: z.string(),
  assetClass: z.string(),
  region: z.string(),
  sector: z.string(),
  investedAmount: z.number(),
  returnedAmount: z.number(),
  soldProfit: z.number(),
  soldProfitPercent: z.number(),
  holdingInflationPercent: z.number(),
  realProfitEuros: z.number(),
  date: z.string(),
});
export type SoldHolding = z.infer<typeof soldHolding>;

export const concentrationFinding = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('company'), name: z.string(), percent: z.number() }),
  z.object({ kind: z.literal('sector'), sector: z.string(), percent: z.number() }),
  z.object({ kind: z.literal('crypto'), percent: z.number() }),
  z.object({ kind: z.literal('topHoldings'), count: z.number(), percent: z.number() }),
]);
export type ConcentrationFinding = z.infer<typeof concentrationFinding>;

export const sectorShare = z.object({
  /** A sector, the cash, or what is left over: no sector, or the smaller sectors folded together. */
  kind: z.enum(['sector', 'cash', 'other']),
  /** The sector as stored; empty unless `kind` is "sector". */
  sector: z.string(),
  percent: z.number(),
});
export type SectorShare = z.infer<typeof sectorShare>;

export const idleCashNote = z.object({
  cash: z.number(),
  sharePercent: z.number(),
  /** About what a year of inflation takes from the cash's buying power. */
  annualLoss: z.number(),
  inflationRatePercent: z.number(),
  hasForeignCash: z.boolean(),
});
export type IdleCashNote = z.infer<typeof idleCashNote>;

/** One holding, with everything it earned or lost: what is still held plus what selling locked in. */
export const storyHolding = z.object({ symbol: z.string(), name: z.string(), profit: z.number(), stillHeld: z.boolean() });
export type StoryHolding = z.infer<typeof storyHolding>;

export const profitStory = z.object({
  /** The holdings that earned the profit, biggest first; empty when `mostlyOne` says it all. */
  contributors: z.array(storyHolding),
  mostlyOne: storyHolding.nullable(),
  detractor: storyHolding.nullable(),
  /** How far the portfolio is ahead of the world index (negative: behind); `same` when the gap is too small to say either. */
  index: z.object({ difference: z.number(), same: z.boolean() }).nullable(),
});
export type ProfitStory = z.infer<typeof profitStory>;

/** `GET /api/portfolio/stats`: every figure of the home screen. */
export const portfolioOverviewResponse = z.object({
  netWorth: z.number(),
  realNetWorth: z.number(),
  cashBalance: z.number(),
  cashBalances: z.array(cashBalanceLine),
  moneyPutIn: z.number(),
  openInvestedValue: z.number(),
  openMarketValue: z.number(),
  soldProfit: z.number(),
  openProfit: z.number(),
  realSoldProfit: z.number(),
  realOpenProfit: z.number(),
  dividends: z.number(),
  pricesAvailable: z.boolean(),
  totalProfit: z.number(),
  totalFees: z.number(),
  allTimeRoiPercent: z.number(),
  realProfitEuros: z.number(),
  realRoiPercent: z.number(),
  country: z.string(),
  baseCurrency: z.string(),
  breakdowns: z.object({ regions: z.array(breakdownLine), sectors: z.array(breakdownLine), assetClasses: z.array(breakdownLine) }),
  positions: z.array(openHolding),
  soldAssets: z.array(soldHolding),
  /** The person's own rate, or the published one; absent while neither is known. */
  annualInflationRate: z.number().optional(),
  inflationRateTyped: z.boolean().optional(),
  publishedInflation: inflationReadingSchema.nullable().optional(),
  insights: z.object({
    concentration: z.array(concentrationFinding),
    sectorShares: z.array(sectorShare),
    idleCash: idleCashNote.nullable(),
    profitStory: profitStory.nullable(),
  }),
});
export type PortfolioOverviewResponse = z.infer<typeof portfolioOverviewResponse>;

/** The choice for somewhere whose prices are not followed: the person types their own rate. */
export const OTHER_COUNTRY = 'Custom';
export const settingsCountrySchema = z.enum([...INFLATION_COUNTRY_NAMES, OTHER_COUNTRY]);

/** `POST /api/user/config` answers what is now saved. */
export const savedSettingsResponse = z.object({
  success: z.literal(true),
  config: z.object({
    country: z.string(),
    baseCurrency: z.string(),
    annualInflationRate: z.number().optional(),
    inflationRateTyped: z.boolean(),
    publishedInflation: inflationReadingSchema.nullable(),
  }),
});
export type SavedSettingsResponse = z.infer<typeof savedSettingsResponse>;
