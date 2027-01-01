import { dateRangesOverlap, type DateRange } from '../contracts/calendarDate';
import { incomeReferenceDay } from '../contracts/incomeGaps';
import type { CalendarDate, FixedCostCategory, PhaseStatus } from '../contracts/vocabulary';
import { AVERAGE_DAYS_PER_MONTH, compareCalendarDates, daysInclusive, lastDayLived } from './calendarDate';
import { InvalidLivingPhaseError } from './errors';
import { effectiveMonthlyCosts, type BilledCost, type CategoryCost } from './effectiveCosts';
import { baselineSavingsCapacity, endedCostsBurnedMinor, type FixedCost } from './fixedCosts';
import { averageMonthlyIncomeMinor, earnedIncomeMinor, monthlyIncomeOn, type IncomeStream } from './income';
import { roundHalfAwayFromZero } from './money';
import type { PhaseSnapshot } from './phaseComparison';
import { costTrend, housingBurden, savingsTrend } from './phaseTrend';
import type { CostTrend, SavingsTrend } from '../contracts/timeline';

export interface FixedCostItem extends FixedCost {
  readonly id: string;
  /** The name the person gave this cost, such as "Digi fibre". */
  readonly label?: string | null;
}

/** A stretch of life in one home: where, when, what came in and what the fixed costs were. */
export interface LivingPhase {
  readonly id: string;
  readonly startDate: CalendarDate;
  /** null means "still living here". */
  readonly endDate: CalendarDate | null;
  readonly currency: string;
  /** Every source of income, added up day by day. None at all is a valid phase: a sabbatical, a gap year. */
  readonly incomeStreams: readonly IncomeStream[];
  readonly fixedCosts: readonly FixedCostItem[];
  /** The bills received for this phase: they move the monthly costs away from what was declared. */
  readonly bills?: readonly BilledCost[];
}

const isMinorAmount = (value: number) => Number.isSafeInteger(value) && value >= 0;

export function createFixedCost(input: FixedCostItem): FixedCostItem {
  if (!isMinorAmount(input.amountMinor)) {
    throw new InvalidLivingPhaseError('A fixed cost must be a whole, non-negative amount of minor units');
  }
  return { ...input };
}

export function createLivingPhase(input: LivingPhase): LivingPhase {
  if (!/^[A-Z]{3}$/.test(input.currency)) {
    throw new InvalidLivingPhaseError('A living phase needs a three-letter ISO currency code');
  }
  if (input.endDate !== null && input.endDate < input.startDate) {
    throw new InvalidLivingPhaseError('A living phase cannot end before it starts');
  }
  for (const stream of input.incomeStreams) {
    if (stream.label.trim() === '') {
      throw new InvalidLivingPhaseError('An income stream needs a label');
    }
    if (!isMinorAmount(stream.amountMinor)) {
      throw new InvalidLivingPhaseError('An income stream must be a whole, non-negative amount of minor units');
    }
    if (stream.endDate !== null && stream.endDate < stream.startDate) {
      throw new InvalidLivingPhaseError('An income stream cannot end before it starts');
    }
    if (stream.kind === 'ONE_TIME' && stream.endDate !== null) {
      throw new InvalidLivingPhaseError('A one-time deposit has a single day');
    }
  }
  return { ...input, fixedCosts: input.fixedCosts.map(createFixedCost) };
}

const byStartThenId = (a: DateRange & { id: string }, b: DateRange & { id: string }) =>
  compareCalendarDates(a.startDate, b.startDate) || compareCalendarDates(a.id, b.id);

/** Every pair of overlapping phases, the earlier-starting phase first, in a stable order. */
export function findOverlaps(
  phases: readonly (DateRange & { id: string })[]
): readonly (readonly [string, string])[] {
  const ordered = [...phases].sort(byStartThenId);
  const pairs: (readonly [string, string])[] = [];
  for (let first = 0; first < ordered.length; first++) {
    for (let second = first + 1; second < ordered.length; second++) {
      if (dateRangesOverlap(ordered[first], ordered[second])) pairs.push([ordered[first].id, ordered[second].id]);
    }
  }
  return pairs;
}

/** The ids of existing phases a candidate would overlap, ignoring the candidate itself when editing. */
export function findConflicts(
  candidate: DateRange & { id?: string },
  existing: readonly (DateRange & { id: string })[]
): readonly string[] {
  return existing
    .filter((other) => other.id !== candidate.id && dateRangesOverlap(candidate, other))
    .map((other) => other.id);
}

export function phaseStatus(phase: DateRange, asOf: CalendarDate): PhaseStatus {
  if (asOf < phase.startDate) return 'upcoming';
  if (phase.endDate !== null && asOf > phase.endDate) return 'past';
  return 'current';
}

/** Average months lived in a phase up to the as-of day, counting both ends; 0 before it starts. */
export function phaseMonths(phase: DateRange, asOf: CalendarDate): number {
  if (asOf < phase.startDate) return 0;
  return daysInclusive(phase.startDate, lastDayLived(phase, asOf)) / AVERAGE_DAYS_PER_MONTH;
}

export interface TimelineEntry {
  readonly phaseId: string;
  readonly startDate: CalendarDate;
  readonly endDate: CalendarDate | null;
  readonly status: PhaseStatus;
  readonly currency: string;
  readonly monthlyIncomeMinor: number;
  readonly monthlyFixedCostsMinor: number;
  readonly savingsCapacityMinor: number;
  readonly savingsRate: number | null;
  /** The same picture with the average month of the stay in place of the current rate. */
  readonly averageMonthlyIncomeMinor: number;
  readonly averageSavingsCapacityMinor: number;
  readonly averageSavingsRate: number | null;
  readonly fixedCostsByCategoryMinor: Readonly<Record<FixedCostCategory, number>>;
  /** Where each category's monthly cost comes from: what was declared, or the bills received. */
  readonly costBasisByCategory: Readonly<Record<FixedCostCategory, Pick<CategoryCost, 'basis' | 'billCount'>>>;
  /** What each category would cost per month from the declared rates alone, to set beside what the bills say. */
  readonly declaredCostsByCategoryMinor: Readonly<Record<FixedCostCategory, number>>;
  readonly months: number;
  readonly totalIncomeMinor: number;
  readonly totalFixedCostsMinor: number;
  /** Rent plus utilities over income, today's and over the average month. */
  readonly housingBurden: number | null;
  readonly averageHousingBurden: number | null;
  /** What the bills of the last three complete months did against the three before. */
  readonly costTrend: CostTrend | null;
  /** The share of income kept against the home before this one. */
  readonly savingsTrend: SavingsTrend | null;
  readonly averageSavingsTrend: SavingsTrend | null;
}

/** The rates the person declared for a phase, as the cost maths reads them. */
function declaredCostsOf(phase: LivingPhase) {
  return phase.fixedCosts.map(({ category, cadence, amountMinor, label, endDate }) => ({
    category,
    cadence,
    amountMinor,
    label: label ?? null,
    endDate: endDate ?? null,
  }));
}

const monthlyOf = (byCategory: Readonly<Record<FixedCostCategory, CategoryCost>>) =>
  Object.fromEntries(Object.entries(byCategory).map(([category, { monthlyMinor }]) => [category, monthlyMinor])) as Record<FixedCostCategory, number>;

/**
 * A phase's monthly picture: what comes in on the as-of day (the phase's own first or last day when it is
 * upcoming or past) and what each category costs per month, declared rates and bills together.
 * Comparisons and the timeline are built from it.
 */
export function phaseSnapshot(
  phase: LivingPhase,
  asOf: CalendarDate
): PhaseSnapshot & { readonly savingsRate: number | null; readonly costBasisByCategory: TimelineEntry['costBasisByCategory'] } {
  const costs = effectiveMonthlyCosts({ declared: declaredCostsOf(phase), bills: phase.bills ?? [], asOf });
  const monthlyIncomeMinor = monthlyIncomeOn(phase.incomeStreams, incomeReferenceDay(phase, asOf));
  const { capacityMinor, savingsRate } = baselineSavingsCapacity({
    monthlyIncomeMinor,
    monthlyFixedCostsMinor: costs.monthlyFixedCostsMinor,
  });

  const byCategory = Object.entries(costs.byCategory) as [FixedCostCategory, CategoryCost][];
  return {
    currency: phase.currency,
    monthlyIncomeMinor,
    monthlyFixedCostsMinor: costs.monthlyFixedCostsMinor,
    savingsCapacityMinor: capacityMinor,
    savingsRate,
    fixedCostsByCategoryMinor: monthlyOf(costs.byCategory),
    costBasisByCategory: Object.fromEntries(
      byCategory.map(([category, { basis, billCount }]) => [category, { basis, billCount }])
    ) as TimelineEntry['costBasisByCategory'],
  };
}

/** What each category costs per month when only the declared rates count and no bill has replaced them. */
function declaredMonthlyByCategory(phase: LivingPhase, asOf: CalendarDate): Record<FixedCostCategory, number> {
  return monthlyOf(effectiveMonthlyCosts({ declared: declaredCostsOf(phase), bills: [], asOf }).byCategory);
}

/** The chapters of a life, oldest first, each with its monthly burn, savings capacity and totals so far. */
export function buildTimeline(phases: readonly LivingPhase[], asOf: CalendarDate): TimelineEntry[] {
  const entries = [...phases].sort(byStartThenId).map((phase) => {
    const snapshot = phaseSnapshot(phase, asOf);
    const months = phaseMonths(phase, asOf);
    const span = { streams: phase.incomeStreams, startDate: phase.startDate, endDate: phase.endDate };
    const averageMonthlyIncome = averageMonthlyIncomeMinor(span, asOf);
    const averageCapacity = baselineSavingsCapacity({ monthlyIncomeMinor: averageMonthlyIncome, monthlyFixedCostsMinor: snapshot.monthlyFixedCostsMinor });
    const average = {
      averageMonthlyIncomeMinor: averageMonthlyIncome,
      averageSavingsCapacityMinor: averageCapacity.capacityMinor,
      averageSavingsRate: averageCapacity.savingsRate,
    };

    return {
      ...snapshot,
      phaseId: phase.id,
      startDate: phase.startDate,
      endDate: phase.endDate,
      status: phaseStatus(phase, asOf),
      declaredCostsByCategoryMinor: declaredMonthlyByCategory(phase, asOf),
      months,
      totalIncomeMinor: earnedIncomeMinor(span, asOf),
      ...average,
      totalFixedCostsMinor: roundHalfAwayFromZero(snapshot.monthlyFixedCostsMinor * months) + endedCostsBurnedMinor(phase.fixedCosts, phase, asOf),
      housingBurden: housingBurden(snapshot.monthlyIncomeMinor, snapshot.fixedCostsByCategoryMinor),
      averageHousingBurden: housingBurden(averageMonthlyIncome, snapshot.fixedCostsByCategoryMinor),
      costTrend: costTrend(phase.bills ?? [], asOf, phase.currency),
    };
  });

  return entries.map((entry) => {
    // The home lived in before: the latest one that started earlier.
    const previous = entries.filter((other) => other.startDate < entry.startDate).at(-1);
    return {
      ...entry,
      savingsTrend: savingsTrend(entry.savingsRate, previous?.savingsRate ?? null),
      averageSavingsTrend: savingsTrend(entry.averageSavingsRate, previous?.averageSavingsRate ?? null),
    };
  });
}
