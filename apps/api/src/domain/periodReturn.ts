import { RETURN_PERIODS, type PeriodReturnResponse, type ReturnPeriod } from '../contracts/portfolioHistory';
import type { HistoryPoint } from './portfolioSnapshots';

const MS_PER_DAY = 86_400_000;
const time = (point: HistoryPoint) => new Date(point.date_time).getTime();

/**
 * Return over a window of the value history: end value - start value - net money moved in, as a percentage of the
 * money at work (the start value plus each deposit weighted by the time it was invested: the Modified Dietz method).
 * `from === null` means since the first deposit. Pure: the window's end date is an argument.
 */
export function periodReturn(points: readonly HistoryPoint[], from: Date | null, to: Date): PeriodReturnResponse {
  const inWindowEnd = points.filter((p) => time(p) <= to.getTime());
  if (inWindowEnd.length === 0) return { gain: 0, percent: 0 };

  const baseline = from === null ? undefined : [...inWindowEnd].reverse().find((p) => time(p) <= from.getTime());
  const startTime = baseline ? time(baseline) : time(inWindowEnd[0]);
  const startValue = baseline ? baseline.portfolio_value_in_reporting_currency : 0;
  const moves = inWindowEnd.filter((p) => (baseline ? time(p) > time(baseline) : true) && p.cashflow_in_reporting_currency !== 0);

  const endTime = time(inWindowEnd[inWindowEnd.length - 1]);
  const endValue = inWindowEnd[inWindowEnd.length - 1].portfolio_value_in_reporting_currency;
  const span = Math.max(endTime - startTime, MS_PER_DAY);

  const netMoved = moves.reduce((sum, p) => sum + p.cashflow_in_reporting_currency, 0);
  const gain = endValue - startValue - netMoved;

  const atWork = moves.reduce((sum, p) => sum + p.cashflow_in_reporting_currency * Math.min(1, Math.max(0, (endTime - time(p)) / span)), startValue);
  return { gain, percent: atWork > 0 ? (gain / atWork) * 100 : 0 };
}

/** The day (UTC, like the readings) a window reaching back from `reference` starts on; null for the whole history. */
function periodStartDate(period: ReturnPeriod, reference: Date): Date | null {
  const start = new Date(reference);
  switch (period) {
    case '1M':
      start.setUTCMonth(start.getUTCMonth() - 1);
      return start;
    case '3M':
      start.setUTCMonth(start.getUTCMonth() - 3);
      return start;
    case '1Y':
      start.setUTCFullYear(start.getUTCFullYear() - 1);
      return start;
    case 'YTD':
      return new Date(Date.UTC(reference.getUTCFullYear(), 0, 1));
    case 'All':
      return null;
  }
}

/** The return of every fixed window, each reaching back from the newest reading. */
export function periodReturns(points: readonly HistoryPoint[]): Record<ReturnPeriod, PeriodReturnResponse> {
  const newest = points.length > 0 ? new Date(points[points.length - 1].date_time) : new Date(0);
  return Object.fromEntries(RETURN_PERIODS.map((period) => [period, periodReturn(points, periodStartDate(period, newest), newest)])) as Record<ReturnPeriod, PeriodReturnResponse>;
}

/** The return between two calendar days, both whole and included (UTC). */
export const returnBetween = (points: readonly HistoryPoint[], from: string, to: string): PeriodReturnResponse =>
  periodReturn(points, new Date(`${from}T00:00:00.000Z`), new Date(`${to}T23:59:59.999Z`));
