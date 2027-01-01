import type { PortfolioOverviewResponse } from '../contracts';
import type { PortfolioStatus } from '../hooks/usePortfolio';

/** An account where nothing was ever logged: home asks for a first transaction instead of drawing figures of zero. */
export function isEmptyAccount(stats: Pick<PortfolioOverviewResponse, 'positions' | 'soldAssets' | 'cashBalance' | 'netWorth' | 'moneyPutIn'>): boolean {
  return stats.positions.length === 0 && stats.soldAssets.length === 0 && stats.cashBalance === 0 && stats.netWorth === 0 && stats.moneyPutIn === 0;
}

export type HomeView = 'loading' | 'failed' | 'first-transaction' | 'portfolio';

/**
 * Which home the person sees. The empty-account card belongs only to a successful answer with nothing in it: while
 * the server has not answered, or could not, the figures of zero are not an account's truth.
 */
export function homeView(status: PortfolioStatus, stats: Parameters<typeof isEmptyAccount>[0]): HomeView {
  if (status === 'loading') return 'loading';
  if (status === 'failed') return 'failed';
  return isEmptyAccount(stats) ? 'first-transaction' : 'portfolio';
}

/** The two things a new account is asked for, in this order. */
export type FirstStep = 'have' | 'month';

export interface FirstStepsInput {
  /** Something is recorded in the portfolio. */
  hasPortfolio: boolean;
  /** A home is lived in today; null when that could not be read. */
  hasHome: boolean | null;
  /** The questions about the month were put off. */
  monthSkipped: boolean;
}

export interface FirstStepsView {
  /** The step the first run's dialog asks for; null when there is nothing to ask. */
  ask: FirstStep | null;
  /** The month was put off and is still missing: it keeps one quiet line with a way back. */
  skipped: boolean;
  /** What is already there, for the progress shown. */
  done: Record<FirstStep, boolean>;
}

/**
 * What the first run asks, from real answers and the one skip. What the person has cannot be put off: without it there is
 * nothing to show. A home that could not be read is never asked for: the person may already have one.
 */
export function firstSteps({ hasPortfolio, hasHome, monthSkipped }: FirstStepsInput): FirstStepsView {
  const done = { have: hasPortfolio, month: hasHome === true };
  if (!done.have) return { ask: 'have', skipped: false, done };
  const missing = hasHome === false;
  return { ask: missing && !monthSkipped ? 'month' : null, skipped: missing && monthSkipped, done };
}
