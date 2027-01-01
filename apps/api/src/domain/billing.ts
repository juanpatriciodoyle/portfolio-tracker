import type { BillingCadence, CalendarDate, FixedCostCategory } from '../contracts/vocabulary';
import { periodFitsCadence, maxPeriodDays } from '../contracts/billingPeriod';
import { daysInclusive } from './calendarDate';
import { InvalidBillingRecordError } from './errors';

/** A bill actually received: what it cost and which days it covers (both ends included). */
export interface BillingRecord {
  readonly id: string;
  readonly phaseId: string;
  readonly category: FixedCostCategory;
  readonly cadence: BillingCadence;
  readonly periodStart: CalendarDate;
  readonly periodEnd: CalendarDate;
  /** In minor units of the living phase's currency. */
  readonly amountMinor: number;
}

/** Longest period one bill may cover: an annual bill plus generous slack. */
const MAX_PERIOD_DAYS = 800;

export function createBillingRecord(input: BillingRecord): BillingRecord {
  if (!Number.isSafeInteger(input.amountMinor) || input.amountMinor < 0) {
    throw new InvalidBillingRecordError('A bill must be a whole, non-negative amount of minor units');
  }
  if (input.periodEnd < input.periodStart) {
    throw new InvalidBillingRecordError('A bill period cannot end before it starts');
  }
  if (!periodFitsCadence(input.cadence, input.periodStart, input.periodEnd)) {
    throw new InvalidBillingRecordError(`A ${input.cadence} bill cannot cover more than ${maxPeriodDays(input.cadence)} days`);
  }
  if (daysInclusive(input.periodStart, input.periodEnd) > MAX_PERIOD_DAYS) {
    throw new InvalidBillingRecordError('A bill cannot cover more than two years');
  }
  return { ...input };
}
