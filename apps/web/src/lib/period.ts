import type { HistoryPoint } from '../contracts';

/** One real reading of the portfolio (see `GET /api/portfolio/history`): the chart and the period figures are made of these only. */
export type ChartDataPoint = HistoryPoint;

/** The windows the person can look at. All of them are measured from real readings; see `lib/periodAvailability.ts`. */
export type ReportingPeriod = 'All' | 'YTD' | '1Y' | '3M' | '1M' | 'Custom';

export interface DateRange {
  fromDate: string; // YYYY-MM-DD
  toDate: string; // YYYY-MM-DD
}

/** The day a window reaching back from `reference` starts on (UTC, like the readings and the API's returns). `null` for the ones that are not a fixed stretch (All, Custom). */
export function periodStartDate(period: ReportingPeriod, reference: Date): Date | null {
  switch (period) {
    case '1M': {
      const start = new Date(reference);
      start.setUTCMonth(reference.getUTCMonth() - 1);
      return start;
    }
    case '3M': {
      const start = new Date(reference);
      start.setUTCMonth(reference.getUTCMonth() - 3);
      return start;
    }
    case '1Y': {
      const start = new Date(reference);
      start.setUTCFullYear(reference.getUTCFullYear() - 1);
      return start;
    }
    case 'YTD':
      return new Date(Date.UTC(reference.getUTCFullYear(), 0, 1));
    case 'All':
    case 'Custom':
      return null;
  }
}

/** The readings inside the chosen window, and the days it spans. A window with no reading shows them all. */
export function filterDataByPeriod(
  data: ChartDataPoint[],
  period: ReportingPeriod,
  customRange?: DateRange
): {
  filteredData: ChartDataPoint[];
  startDate: Date;
  endDate: Date;
} {
  if (!data.length) {
    const now = new Date();
    return { filteredData: [], startDate: now, endDate: now };
  }

  const maxDate = new Date(data[data.length - 1].date_time);
  let minDate = periodStartDate(period, maxDate) ?? new Date(data[0].date_time);

  if (period === 'Custom' && customRange?.fromDate && customRange?.toDate) {
    minDate = new Date(customRange.fromDate);
    const to = new Date(customRange.toDate);
    to.setUTCHours(23, 59, 59, 999);
    const filtered = data.filter((d) => {
      const ptDate = new Date(d.date_time);
      return ptDate >= minDate && ptDate <= to;
    });
    return { filteredData: filtered, startDate: minDate, endDate: to };
  }

  const filteredData = data.filter((d) => new Date(d.date_time) >= minDate);
  return {
    filteredData: filteredData.length > 0 ? filteredData : data,
    startDate: minDate,
    endDate: maxDate,
  };
}
