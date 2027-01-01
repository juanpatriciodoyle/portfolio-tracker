import type { DateRange } from '../contracts/calendarDate';
import type { CalendarDate } from '../contracts/vocabulary';
import { phaseStatus } from './livingPhase';

export type PhaseSpan = DateRange & { readonly id: string };

/**
 * The living phase a bill most likely belongs to: the one that covers the start of the period it bills
 * for, or, when the bill states no period, the one that is current today. `null` when none fits.
 */
export function phaseForBill(phases: readonly PhaseSpan[], periodStart: CalendarDate | null, today: CalendarDate): string | null {
  return phases.find((phase) => phaseStatus(phase, periodStart ?? today) === 'current')?.id ?? null;
}
