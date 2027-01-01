import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi, type Mock } from 'vitest';
import * as http from '../../lib/authorizedFetch';
import type { DateRange, ReportingPeriod } from '../../lib/period';
import { makeHistory, makeOverview } from '../../test/fixtures';
import { clearPortfolioCache, usePeriodReturn, usePortfolio } from '../usePortfolio';

vi.mock('../../lib/authorizedFetch', () => ({ readAuthToken: vi.fn() }));

const readAuthToken = http.readAuthToken as unknown as Mock<() => string | null>;

const server = vi.fn<(path: string, init?: RequestInit) => Promise<Response>>();

const stats = makeOverview({ netWorth: 1000, cashBalance: 100 });
const point = (value: number) => ({
  date_time: '2026-01-01T00:00:00.000Z',
  portfolio_value_in_reporting_currency: value,
  cumulative_cost_in_reporting_currency: value,
  cashflow_in_reporting_currency: value,
  benchmark_value_in_reporting_currency: null,
});
/** What `GET /api/portfolio/history` answers: real readings, and the day they begin. */
const history = (...values: number[]) => makeHistory({ realFrom: '2026-01-01', points: values.map(point) });

const answer = (body: unknown, ok = true) => Promise.resolve({ ok, status: ok ? 200 : 500, json: async () => body } as Response);

/** Answers each endpoint from the maps, so a test can change what the server says between loads. */
function serve(responses: { stats?: () => Promise<Response>; history?: () => Promise<Response> } = {}) {
  server.mockImplementation((path) => {
    if (path === '/api/portfolio/stats') return (responses.stats ?? (() => answer(stats)))();
    if (path === '/api/portfolio/history') return (responses.history ?? (() => answer(history(1000))))();
    throw new Error(`unexpected request ${path}`);
  });
}

beforeEach(() => {
  clearPortfolioCache();
  readAuthToken.mockReset();
  readAuthToken.mockReturnValue('token-a');
  server.mockReset();
  vi.stubGlobal('fetch', server);
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
});

describe('usePortfolio', () => {
  it('asks nothing while nobody is signed in', () => {
    serve();
    const { result } = renderHook(() => usePortfolio(false));

    expect(server).not.toHaveBeenCalled();
    expect(result.current.status).toBe('loading');
    expect(result.current.stats.netWorth).toBe(0);
  });

  it('loads the figures and the value history, then says it has loaded', async () => {
    serve();
    const { result } = renderHook(() => usePortfolio(true));

    await waitFor(() => expect(result.current.status).toBe('ready'));
    expect(result.current.stats.netWorth).toBe(1000);
    expect(result.current.history.points).toHaveLength(1);
    expect(result.current.history.realFrom).toBe('2026-01-01');
  });

  it('says it failed, and keeps the empty figures, when the server refuses', async () => {
    serve({ stats: () => answer({}, false), history: () => answer({}, false) });
    const { result } = renderHook(() => usePortfolio(true));

    await waitFor(() => expect(result.current.status).toBe('failed'));
    expect(result.current.stats.netWorth).toBe(0);
    expect(result.current.stats.baseCurrency).toBe('EUR');
    expect(result.current.history).toEqual(makeHistory());
  });

  it('treats a history that does not match its contract as no answer, rather than drawing from it, and says it failed', async () => {
    serve({ history: () => answer([{ date_time: 'x', portfolio_value_in_reporting_currency: 5 }]) });
    const { result } = renderHook(() => usePortfolio(true));

    await waitFor(() => expect(result.current.status).toBe('failed'));
    expect(result.current.history).toEqual(makeHistory());
    expect(result.current.stats.netWorth).toBe(1000);
  });

  it('says it failed, and keeps the empty figures, when the network fails', async () => {
    server.mockRejectedValue(new Error('offline'));
    const { result } = renderHook(() => usePortfolio(true));

    await waitFor(() => expect(result.current.status).toBe('failed'));
    expect(result.current.stats.netWorth).toBe(0);
  });

  it('is loading until the first answer, and never "ready" before the server has said anything', async () => {
    serve({ stats: () => new Promise<Response>(() => undefined) });
    const { result } = renderHook(() => usePortfolio(true));

    expect(result.current.status).toBe('loading');
  });

  it('keeps the last good figures and stays ready when a later refresh fails', async () => {
    serve();
    const { result } = renderHook(() => usePortfolio(true));
    await waitFor(() => expect(result.current.status).toBe('ready'));

    serve({ stats: () => answer({}, false), history: () => answer({}, false) });
    act(() => result.current.refresh());
    await waitFor(() => expect(server).toHaveBeenCalledTimes(4));

    expect(result.current.status).toBe('ready');
    expect(result.current.stats.netWorth).toBe(1000);
  });

  it('goes back to loading on retry after a failure, and is ready when the server answers', async () => {
    serve({ stats: () => answer({}, false), history: () => answer({}, false) });
    const { result } = renderHook(() => usePortfolio(true));
    await waitFor(() => expect(result.current.status).toBe('failed'));

    serve();
    act(() => result.current.refresh());
    expect(result.current.status).toBe('loading');

    await waitFor(() => expect(result.current.status).toBe('ready'));
    expect(result.current.stats.netWorth).toBe(1000);
  });

  it('loads again on refresh, with what the server says now', async () => {
    serve();
    const { result } = renderHook(() => usePortfolio(true));
    await waitFor(() => expect(result.current.stats.netWorth).toBe(1000));

    serve({ stats: () => answer({ ...stats, netWorth: 2500 }) });
    act(() => result.current.refresh());

    await waitFor(() => expect(result.current.stats.netWorth).toBe(2500));
  });

  it('shows the chosen country at once and then loads what the server computed for it', async () => {
    serve();
    const { result } = renderHook(() => usePortfolio(true));
    await waitFor(() => expect(result.current.status).toBe('ready'));

    serve({ stats: () => answer({ ...stats, country: 'Argentina', annualInflationRate: 40 }) });
    act(() => result.current.applyCountry('Argentina', 41.5));
    expect(result.current.stats.country).toBe('Argentina');
    expect(result.current.stats.annualInflationRate).toBe(41.5);

    await waitFor(() => expect(result.current.stats.annualInflationRate).toBe(40));
  });

  describe('remembering the last answer', () => {
    it('shows the last answer at once when the person comes back, and says it came from memory', async () => {
      serve();
      const first = renderHook(() => usePortfolio(true));
      await waitFor(() => expect(first.result.current.status).toBe('ready'));
      first.unmount();

      serve({ stats: () => new Promise<Response>(() => undefined) });
      const back = renderHook(() => usePortfolio(true));

      expect(back.result.current.status).toBe('ready');
      expect(back.result.current.stats.netWorth).toBe(1000);
      expect(back.result.current.history.points).toHaveLength(1);
      expect(back.result.current.fromMemory).toBe(true);
    });

    it('still asks the server and replaces what it showed with what it answers', async () => {
      serve();
      const first = renderHook(() => usePortfolio(true));
      await waitFor(() => expect(first.result.current.status).toBe('ready'));
      first.unmount();

      serve({ stats: () => answer({ ...stats, netWorth: 1500 }) });
      const back = renderHook(() => usePortfolio(true));

      await waitFor(() => expect(back.result.current.stats.netWorth).toBe(1500));
      expect(server).toHaveBeenCalledWith('/api/portfolio/stats', expect.anything());
    });

    it('is not from memory the first time', async () => {
      serve();
      const { result } = renderHook(() => usePortfolio(true));
      expect(result.current.fromMemory).toBe(false);
      await waitFor(() => expect(result.current.status).toBe('ready'));
    });

    it('never shows one person the figures of another', async () => {
      serve();
      const first = renderHook(() => usePortfolio(true));
      await waitFor(() => expect(first.result.current.status).toBe('ready'));
      first.unmount();

      readAuthToken.mockReturnValue('token-b');
      serve({ stats: () => new Promise<Response>(() => undefined) });
      const other = renderHook(() => usePortfolio(true));

      expect(other.result.current.status).toBe('loading');
      expect(other.result.current.stats.netWorth).toBe(0);
      expect(other.result.current.fromMemory).toBe(false);
    });

    it('forgets everything on clear, as when signing out', async () => {
      serve();
      const first = renderHook(() => usePortfolio(true));
      await waitFor(() => expect(first.result.current.status).toBe('ready'));
      first.unmount();

      clearPortfolioCache();
      serve({ stats: () => new Promise<Response>(() => undefined) });
      const back = renderHook(() => usePortfolio(true));

      expect(back.result.current.status).toBe('loading');
    });

    it('does not remember a refusal as if it were an answer', async () => {
      serve({ stats: () => answer({}, false), history: () => answer([], false) });
      const first = renderHook(() => usePortfolio(true));
      await waitFor(() => expect(first.result.current.status).toBe('failed'));
      first.unmount();

      serve({ stats: () => new Promise<Response>(() => undefined) });
      const back = renderHook(() => usePortfolio(true));
      expect(back.result.current.status).toBe('loading');
    });
  });
});

describe('usePeriodReturn', () => {
  const known = makeHistory({ returns: { ...makeHistory().returns, '1M': { gain: 100, percent: 5 } } });
  const range = { fromDate: '2026-01-01', toDate: '2026-02-01' };
  const renderReturn = (period: ReportingPeriod, dates?: DateRange) =>
    renderHook((props: { period: ReportingPeriod; dates?: DateRange }) => usePeriodReturn(known, props.period, props.dates), { initialProps: { period, dates } });

  it('reads the fixed periods from the history, without asking', () => {
    const { result } = renderReturn('1M');
    expect(result.current).toEqual({ gain: 100, percent: 5 });
    expect(server).not.toHaveBeenCalled();
  });

  it('asks for the chosen dates, and has no figure until they are answered', async () => {
    server.mockImplementation(() => answer({ gain: 7, percent: 1 }));
    const { result } = renderReturn('Custom', range);

    expect(result.current).toBeNull();
    await waitFor(() => expect(result.current).toEqual({ gain: 7, percent: 1 }));
    expect(server).toHaveBeenCalledWith('/api/portfolio/return?from=2026-01-01&to=2026-02-01', expect.anything());
  });

  it('never shows the figure of other dates', async () => {
    server.mockImplementation(() => answer({ gain: 7, percent: 1 }));
    const { result, rerender } = renderReturn('Custom', range);
    await waitFor(() => expect(result.current).not.toBeNull());

    server.mockImplementation(() => new Promise<Response>(() => undefined));
    rerender({ period: 'Custom', dates: { ...range, toDate: '2026-03-01' } });
    expect(result.current).toBeNull();
  });
});
