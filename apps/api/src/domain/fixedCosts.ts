import type { CalendarDate, CostCadence, FixedCostCategory } from '../contracts/vocabulary';
import { MONTHS_PER_CADENCE } from '../contracts/billingPeriod';
import { AVERAGE_DAYS_PER_MONTH, daysInclusive, lastDayLived } from './calendarDate';
import { roundHalfAwayFromZero } from './money';

const MONTHS_PER_YEAR = 12;

export interface FixedCost {
  readonly category: FixedCostCategory;
  readonly cadence: CostCadence;
  /** What one payment costs, in minor units of the phase's currency. */
  readonly amountMinor: number;
  /** The last day the person paid it; absent or null while it runs. An ended cost still counts for the days up to it. */
  readonly endDate?: CalendarDate | null;
}

/** Whether a cost is still being paid on a day: it stays active through its end date and drops out the day after. */
export const isActiveOn = (cost: Pick<FixedCost, 'endDate'>, day: CalendarDate): boolean => cost.endDate == null || cost.endDate >= day;

/**
 * A payment covering N months is worth amount / N per month. Counting in twelfths of a minor unit
 * (amount x 12/N, always a whole number for 1, 2, 3 and 12) keeps every sum exact until the end.
 */
export const twelfthsPerMonth = (cost: FixedCost) => cost.amountMinor * (MONTHS_PER_YEAR / MONTHS_PER_CADENCE[cost.cadence]);

export interface SavingsCapacity {
  /** Income minus fixed costs per month; negative when the costs are larger. */
  readonly capacityMinor: number;
  /** Capacity as a fraction of income; null when there is no income to take a fraction of. */
  readonly savingsRate: number | null;
}

export function baselineSavingsCapacity(input: {
  monthlyIncomeMinor: number;
  monthlyFixedCostsMinor: number;
}): SavingsCapacity {
  const capacityMinor = input.monthlyIncomeMinor - input.monthlyFixedCostsMinor;
  return { capacityMinor, savingsRate: input.monthlyIncomeMinor > 0 ? capacityMinor / input.monthlyIncomeMinor : null };
}

/**
 * What costs that have ended since a phase began cost while they ran: each at its monthly rate, for the days from
 * the phase's first day up to its end date (or the phase's last day so far, if that comes first). Costs still
 * running are not counted here: the monthly burn already carries them.
 */
export function endedCostsBurnedMinor(
  costs: readonly FixedCost[],
  phase: { readonly startDate: CalendarDate; readonly endDate: CalendarDate | null },
  asOf: CalendarDate
): number {
  const phaseLastDay = lastDayLived(phase, asOf);
  if (asOf < phase.startDate) return 0;
  const twelfths = costs.reduce((total, cost) => {
    if (isActiveOn(cost, asOf) || cost.endDate == null || cost.endDate < phase.startDate) return total;
    const lastDay = cost.endDate < phaseLastDay ? cost.endDate : phaseLastDay;
    const months = daysInclusive(phase.startDate, lastDay) / AVERAGE_DAYS_PER_MONTH;
    return total + twelfthsPerMonth(cost) * months;
  }, 0);
  return roundHalfAwayFromZero(twelfths / MONTHS_PER_YEAR);
}
