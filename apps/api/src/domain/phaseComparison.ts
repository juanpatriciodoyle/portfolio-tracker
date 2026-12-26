import { FIXED_COST_CATEGORIES, type FixedCostCategory } from '../contracts/vocabulary';
import { convertAmountMinor } from './standing';

/** What a comparison needs to know about one phase (a timeline entry has all of it). */
export interface PhaseSnapshot {
  readonly currency: string;
  readonly monthlyIncomeMinor: number;
  readonly monthlyFixedCostsMinor: number;
  readonly savingsCapacityMinor: number;
  readonly fixedCostsByCategoryMinor: Readonly<Record<FixedCostCategory, number>>;
}

/** The value of one unit of each currency in a common reference currency (the reference itself is 1). */
export type FxRates = Readonly<Record<string, number>>;

/**
 * A phase's monthly figures in `currency`, each converted and rounded on its own. Figures already in it need no rate.
 * Null when a rate that is needed is missing or unusable.
 */
export function inCurrency(snapshot: PhaseSnapshot, currency: string, fx: FxRates = {}): PhaseSnapshot | null {
  // Whether it can be converted depends on the two rates alone, never on the amount.
  if (convertAmountMinor(0, snapshot.currency, currency, fx) === null) return null;
  const convert = (amountMinor: number) => convertAmountMinor(amountMinor, snapshot.currency, currency, fx)!;
  return {
    currency,
    monthlyIncomeMinor: convert(snapshot.monthlyIncomeMinor),
    monthlyFixedCostsMinor: convert(snapshot.monthlyFixedCostsMinor),
    savingsCapacityMinor: convert(snapshot.savingsCapacityMinor),
    fixedCostsByCategoryMinor: Object.fromEntries(
      FIXED_COST_CATEGORIES.map((category) => [category, convert(snapshot.fixedCostsByCategoryMinor[category])])
    ) as Record<FixedCostCategory, number>,
  };
}
