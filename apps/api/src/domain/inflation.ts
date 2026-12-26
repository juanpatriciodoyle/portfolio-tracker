/**
 * Pure inflation maths: no I/O, no clock, no dependence on the host time zone.
 * Every input (rates, dates, fallback) is an argument and calendar fields are read in UTC.
 * Rates are annual CPI percentages: 2.8 means 2.8%.
 */
import { INFLATION_COUNTRIES, type InflationCountry, type InflationReading } from '../contracts/inflation';

/** Annual inflation (percent) by calendar year. Years without published data are absent. */
export type AnnualInflationRates = Readonly<Partial<Record<number, number>>>;

/**
 * The last resort, used only to work a figure out while nothing has ever been read from either publisher (a new
 * installation that cannot reach them). It is never shown to anyone as a country's inflation.
 */
export const FALLBACK_ANNUAL_INFLATION_PERCENT = 2.8;

const MS_PER_AVERAGE_MONTH = 1000 * 60 * 60 * 24 * 30.44;

const roundToOneDecimal = (value: number) => Math.round(value * 10) / 10;

/** Names once offered for a country that are still stored for some accounts. */
const FORMER_NAMES: Readonly<Partial<Record<string, InflationCountry>>> = { 'Germany / Eurozone': 'Germany' };

/** The country a stored name stands for, or null for one whose prices are not followed. */
export function inflationCountryOf(name: string): InflationCountry | null {
  if (Object.hasOwn(INFLATION_COUNTRIES, name)) return name as InflationCountry;
  return Object.hasOwn(FORMER_NAMES, name) ? (FORMER_NAMES[name] ?? null) : null;
}

/** The newest of the monthly readings, or null with none. */
export function newestReading(months: readonly InflationReading[]): InflationReading | null {
  return months.reduce<InflationReading | null>((newest, reading) => (newest === null || reading.month > newest.month ? reading : newest), null);
}

/** Each year's average of its monthly readings, so far: what stands in for a year the annual series does not have yet. */
export function yearlyAverages(months: readonly InflationReading[]): AnnualInflationRates {
  const byYear = new Map<number, number[]>();
  for (const { month, percent } of months) {
    const year = Number(month.slice(0, 4));
    byYear.set(year, [...(byYear.get(year) ?? []), percent]);
  }
  return Object.fromEntries([...byYear].map(([year, percents]) => [year, roundToOneDecimal(percents.reduce((sum, value) => sum + value, 0) / percents.length)]));
}

/**
 * The rates a holding period is worked out with: the published years; for a year without one, the average of its months;
 * and for a year with neither, the newest reading.
 */
export function ratesToUse(annual: AnnualInflationRates, months: readonly InflationReading[]): { annualRates: AnnualInflationRates; fallbackAnnualRate: number } {
  return {
    annualRates: { ...yearlyAverages(months), ...annual },
    fallbackAnnualRate: newestReading(months)?.percent ?? FALLBACK_ANNUAL_INFLATION_PERCENT,
  };
}

export interface HoldingPeriodInflationInput {
  annualRates: AnnualInflationRates;
  /** Percent applied to any year absent from annualRates. */
  fallbackAnnualRate: number;
  start: Date;
  end: Date;
}

/**
 * Cumulative inflation (percent, rounded to one decimal) over a holding period.
 * Partial years accrue pro rata and are not compounded: the first year counts the months from
 * the start month to December inclusive, the last year the months from January to the end
 * month inclusive, and a period inside a single year counts elapsed 30.44-day months with a
 * one-month minimum. Whole years in between compound.
 */
export function holdingPeriodInflationPercent({
  annualRates,
  fallbackAnnualRate,
  start,
  end,
}: HoldingPeriodInflationInput): number {
  const startYear = start.getUTCFullYear();
  const endYear = end.getUTCFullYear();
  const annualRate = (year: number) => (annualRates[year] ?? fallbackAnnualRate) / 100;

  let compoundFactor = 1.0;

  if (startYear === endYear) {
    const months = Math.max(1, (end.getTime() - start.getTime()) / MS_PER_AVERAGE_MONTH);
    compoundFactor *= 1 + annualRate(startYear) * (months / 12);
  } else {
    for (let year = startYear; year <= endYear; year++) {
      if (year === startYear) {
        const monthsLeftInYear = 12 - start.getUTCMonth();
        compoundFactor *= 1 + annualRate(year) * (monthsLeftInYear / 12);
      } else if (year === endYear) {
        const monthsPassedInYear = end.getUTCMonth() + 1;
        compoundFactor *= 1 + annualRate(year) * (monthsPassedInYear / 12);
      } else {
        compoundFactor *= 1 + annualRate(year);
      }
    }
  }

  return roundToOneDecimal((compoundFactor - 1) * 100);
}

/** Part of `investedAmount` (in its own currency) eroded by `cumulativeInflationPercent`. */
export function inflationLossAmount(investedAmount: number, cumulativeInflationPercent: number): number {
  return investedAmount * (cumulativeInflationPercent / 100);
}

/**
 * What the money put in has lost to inflation since each amount went in: deposits are positive, withdrawals negative
 * (a withdrawal takes its share of the erosion away). `inflationPercent` is the cumulative inflation from the day of
 * that movement until the as-of day.
 */
export function contributionsInflationLoss(contributions: readonly { amount: number; inflationPercent: number }[]): number {
  return contributions.reduce((total, { amount, inflationPercent }) => total + inflationLossAmount(amount, inflationPercent), 0);
}
