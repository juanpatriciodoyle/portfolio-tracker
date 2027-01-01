// GENERATED FILE: do not edit. Source of truth: apps/api/src/contracts. Run `npm run contracts:sync` at the repo root.
import { z } from 'zod';
import { fixedCostCategorySchema } from './fixedCost';
import { calendarDateSchema, countryCodeSchema, currencyCodeSchema } from './primitives';
import { COST_BASES, FX_RATE_SOURCES, PHASE_STATUSES } from './vocabulary';

/** Whole minor units that may be negative (deficits and deltas). */
const signedMinor = z.number().int();

/** Every category is always present, so the UI never has to guess at a missing key. */
const amountsByCategory = z.record(fixedCostCategorySchema, signedMinor);

/** What the bills of the last three complete months cost against the three before, when the difference matters. */
export const costTrend = z.object({
  direction: z.enum(['rose', 'fell']),
  /** How much the average month changed, positive, in minor units. */
  changeMinor: z.number().int(),
  /** The first month of the recent window, as 'YYYY-MM'. */
  sinceMonth: z.string(),
  /** The category that makes up most of the change, when one does. */
  biggestCategory: fixedCostCategorySchema.nullable(),
});
export type CostTrend = z.infer<typeof costTrend>;

/** The share of income kept against the previous home, as fractions: 0.69 for 69%. */
export const savingsTrend = z.object({ direction: z.enum(['up', 'down']), from: z.number(), to: z.number() });
export type SavingsTrend = z.infer<typeof savingsTrend>;

export const timelineEntryDto = z.object({
  phaseId: z.string(),
  name: z.string(),
  city: z.string(),
  countryCode: countryCodeSchema,
  startDate: calendarDateSchema,
  endDate: calendarDateSchema.nullable(),
  status: z.enum(PHASE_STATUSES),
  currency: currencyCodeSchema,
  monthlyIncomeMinor: signedMinor,
  monthlyFixedCostsMinor: signedMinor,
  /** Income minus fixed costs, per month. Negative when fixed costs exceed income. */
  savingsCapacityMinor: signedMinor,
  /** Savings capacity as a fraction of income; null when there is no income. */
  savingsRate: z.number().nullable(),
  /** The same three figures worked out from the average month of the stay instead of the income of the as-of day. */
  averageMonthlyIncomeMinor: signedMinor,
  averageSavingsCapacityMinor: signedMinor,
  averageSavingsRate: z.number().nullable(),
  fixedCostsByCategoryMinor: amountsByCategory,
  /** Where each category's cost comes from (null: nothing declared or billed) and how many bills it was worked out from. */
  costBasisByCategory: z.record(
    fixedCostCategorySchema,
    z.object({ basis: z.enum(COST_BASES).nullable(), billCount: z.number().int().nonnegative() })
  ),
  /** What each category would cost per month from the declared rates alone, beside what the bills say. */
  declaredCostsByCategoryMinor: amountsByCategory,
  /** Months lived in the phase up to the "as of" day (0 for upcoming phases). */
  months: z.number().nonnegative(),
  totalIncomeMinor: signedMinor,
  totalFixedCostsMinor: signedMinor,
  /** Rent plus utilities over income, as a fraction; null with no income. The second is over the average month of the stay. */
  housingBurden: z.number().nullable(),
  averageHousingBurden: z.number().nullable(),
  costTrend: costTrend.nullable(),
  /** This home against the one before it, by today's income and by the average month. */
  savingsTrend: savingsTrend.nullable(),
  averageSavingsTrend: savingsTrend.nullable(),
});
export type TimelineEntryDto = z.infer<typeof timelineEntryDto>;

export const timelineResponse = z.object({
  asOf: calendarDateSchema,
  entries: z.array(timelineEntryDto),
});
export type TimelineResponse = z.infer<typeof timelineResponse>;

/** How many homes one comparison takes. */
export const MIN_COMPARED_PHASES = 2;
export const MAX_COMPARED_PHASES = 4;

export const phaseComparisonResponse = z.discriminatedUnion('comparable', [
  z.object({
    comparable: z.literal(true),
    /** Every amount is in this currency: the most recent home's. */
    currency: currencyCodeSchema,
    /** Each compared home's monthly figures, earliest home first. */
    homes: z
      .array(
        z.object({
          phaseId: z.string(),
          monthlyIncomeMinor: signedMinor,
          monthlyFixedCostsMinor: signedMinor,
          savingsCapacityMinor: signedMinor,
          fixedCostsByCategoryMinor: amountsByCategory,
        })
      )
      .min(MIN_COMPARED_PHASES)
      .max(MAX_COMPARED_PHASES),
    /** Where each rate that was needed came from (BCRA_OFFICIAL is the official Argentine rate); empty when nothing was converted. */
    rateSources: z.array(z.object({ currency: currencyCodeSchema, source: z.enum(FX_RATE_SOURCES) })),
  }),
  z.object({
    comparable: z.literal(false),
    reason: z.literal('FX_REQUIRED'),
    /** The currencies of the chosen homes, earliest home first. */
    currencies: z.array(currencyCodeSchema).min(2),
  }),
]);
export type PhaseComparisonResponse = z.infer<typeof phaseComparisonResponse>;
