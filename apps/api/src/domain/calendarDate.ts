import type { DateRange } from '../contracts/calendarDate';
import type { CalendarDate } from '../contracts/vocabulary';

export * from '../contracts/calendarDate';

/** The last day counted for a stay: the day it ended, or the as-of day while it lasts. */
export const lastDayLived = (span: DateRange, asOf: CalendarDate): CalendarDate => (span.endDate !== null && span.endDate < asOf ? span.endDate : asOf);
