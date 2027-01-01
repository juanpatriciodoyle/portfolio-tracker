import { useCallback, useEffect, useState } from 'react';
import {
  periodReturnResponse,
  portfolioHistoryResponse,
  portfolioOverviewResponse,
  type PeriodReturnResponse,
  type PortfolioHistoryResponse,
  type PortfolioOverviewResponse,
} from '../contracts';
import { apiRequest } from '../lib/apiClient';
import { readAuthToken } from '../lib/authorizedFetch';
import type { DateRange, ReportingPeriod } from '../lib/period';
import { createPortfolioCache } from '../lib/portfolioCache';

/** What an account with nothing in it shows, and what stays on screen if the server cannot be reached. */
const EMPTY_STATS: PortfolioOverviewResponse = {
  netWorth: 0,
  realNetWorth: 0,
  cashBalance: 0,
  cashBalances: [],
  moneyPutIn: 0,
  openInvestedValue: 0,
  openMarketValue: 0,
  openProfit: 0,
  realSoldProfit: 0,
  realOpenProfit: 0,
  dividends: 0,
  pricesAvailable: true,
  soldProfit: 0,
  totalProfit: 0,
  totalFees: 0,
  allTimeRoiPercent: 0,
  realProfitEuros: 0,
  realRoiPercent: 0,
  country: 'Spain',
  baseCurrency: 'EUR',
  breakdowns: { regions: [], sectors: [], assetClasses: [] },
  positions: [],
  soldAssets: [],
  insights: { concentration: [], sectorShares: [], idleCash: null, profitStory: null },
};

const NO_RETURN: PeriodReturnResponse = { gain: 0, percent: 0 };

/** What an account with no readings shows: the chart says its line starts today. */
const NO_HISTORY: PortfolioHistoryResponse = {
  realFrom: null,
  points: [],
  returns: { All: NO_RETURN, YTD: NO_RETURN, '1Y': NO_RETURN, '3M': NO_RETURN, '1M': NO_RETURN },
};

interface PortfolioAnswer {
  stats: PortfolioOverviewResponse | null;
  history: PortfolioHistoryResponse | null;
}

/** Both reads together; what the server refused, could not deliver or sent outside its contract comes back as null so the old figures stay. */
async function loadPortfolio(): Promise<PortfolioAnswer> {
  const [stats, history] = await Promise.all([
    apiRequest('/api/portfolio/stats', portfolioOverviewResponse).catch(() => null),
    apiRequest('/api/portfolio/history', portfolioHistoryResponse).catch(() => null),
  ]);
  return { stats, history };
}

/** The last good answer of this session, so coming back to the dashboard shows figures at once while fresh ones load. */
const remembered = createPortfolioCache<{ stats: PortfolioOverviewResponse; history: PortfolioHistoryResponse }>();

/** Forget every remembered answer: signing out must leave no one's figures behind. */
export function clearPortfolioCache(): void {
  remembered.clear();
}

/**
 * Where the first answer stands: `loading` until the server has answered, `ready` when it gave both the figures and
 * the history (or the last answer of this session is remembered), `failed` when it could not and there is nothing
 * good to show. The screen must never read "failed" as "an account with nothing in it".
 */
export type PortfolioStatus = 'loading' | 'ready' | 'failed';

/**
 * The portfolio's figures and its value history for the person signed in. Loads once `enabled`, and again on
 * `refresh()` (after a transaction, or to retry after a failure). A remembered answer of this session (`fromMemory`)
 * is `ready` at once and stays until the server's own replace it; a later refresh that fails keeps the last good
 * figures instead of turning the screen into an error.
 */
export function usePortfolio(enabled: boolean) {
  const [initial] = useState(() => (enabled ? remembered.read(readAuthToken(), Date.now()) : null));
  const [stats, setStats] = useState<PortfolioOverviewResponse>(initial?.stats ?? EMPTY_STATS);
  const [history, setHistory] = useState<PortfolioHistoryResponse>(initial?.history ?? NO_HISTORY);
  const [status, setStatus] = useState<PortfolioStatus>(initial !== null ? 'ready' : 'loading');
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    void (async () => {
      const person = readAuthToken();
      const answer = await loadPortfolio();
      if (cancelled) return;
      if (answer.stats) setStats(answer.stats);
      if (answer.history) setHistory(answer.history);
      if (answer.stats && answer.history) remembered.write(person, { stats: answer.stats, history: answer.history }, Date.now());
      // A complete answer is ready; an incomplete one only fails the screen while there are no good figures behind it.
      setStatus((before) => (answer.stats && answer.history ? 'ready' : before === 'ready' ? 'ready' : 'failed'));
    })();
    return () => {
      cancelled = true;
    };
  }, [enabled, reloadKey]);

  const refresh = useCallback(() => {
    setStatus((before) => (before === 'failed' ? 'loading' : before));
    setReloadKey((key) => key + 1);
  }, []);

  /** Shows the country and rate just chosen straight away, then loads what the server computed with them. */
  const applyCountry = useCallback(
    (country: string, annualInflationRate: number | undefined) => {
      setStats((previous) => {
        // The sentence about idle cash was worked out with the old rate: it waits for the server's new one.
        const unchanged = previous.country === country && previous.annualInflationRate === annualInflationRate;
        return { ...previous, country, annualInflationRate, insights: unchanged ? previous.insights : { ...previous.insights, idleCash: null } };
      });
      refresh();
    },
    [refresh],
  );

  return { stats, history, status, fromMemory: initial !== null, refresh, applyCountry };
}

/**
 * What the chosen period gained or lost. The fixed periods come with the history; dates the person picked are asked for, and
 * until the answer for those dates arrives (or if it cannot) this is null, so no other figure stands in for it.
 */
export function usePeriodReturn(history: PortfolioHistoryResponse, period: ReportingPeriod, range: DateRange | undefined): PeriodReturnResponse | null {
  const [custom, setCustom] = useState<{ range: DateRange; answer: PeriodReturnResponse } | null>(null);

  useEffect(() => {
    if (period !== 'Custom' || !range) return;
    let cancelled = false;
    const dates = new URLSearchParams({ from: range.fromDate, to: range.toDate });
    apiRequest(`/api/portfolio/return?${dates.toString()}`, periodReturnResponse).then(
      (answer) => {
        if (!cancelled) setCustom({ range, answer });
      },
      () => undefined,
    );
    return () => {
      cancelled = true;
    };
    // A new history means something was recorded: the same dates are asked again.
  }, [period, range, history]);

  if (period !== 'Custom') return history.returns[period];
  const sameDates = custom !== null && custom.range.fromDate === range?.fromDate && custom.range.toDate === range?.toDate;
  return sameDates ? custom.answer : null;
}
