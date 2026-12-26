import type { PortfolioStatus, StatsData } from '../hooks/usePortfolio';

/** An account where nothing was ever logged: home asks for a first transaction instead of drawing figures of zero. */
export function isEmptyAccount(stats: Pick<StatsData, 'positions' | 'soldAssets' | 'cashBalance' | 'netWorth' | 'moneyPutIn'>): boolean {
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

/** The two things a new account is asked for, one card each, in this order. */
export const FIRST_STEPS = ['have', 'month'] as const;
export type FirstStep = (typeof FIRST_STEPS)[number];

export interface FirstStepsInput {
  /** Something is recorded in the portfolio. */
  hasPortfolio: boolean;
  /** A home is lived in today; null when that could not be read. */
  hasHome: boolean | null;
  /** The steps the person put off for now. */
  skipped: readonly FirstStep[];
}

export interface FirstStepsView {
  /** The step the card asks for; null when there is nothing to ask. */
  ask: FirstStep | null;
  /** The steps put off and still not done: each keeps one quiet line with a way back. */
  skipped: FirstStep[];
  /** What is already there, for the two marks on the card. */
  done: Record<FirstStep, boolean>;
}

/**
 * What the first steps show, from real answers and the skips alone. A home that could not be read is neither asked for
 * nor listed: the card never asks for something the person may already have given.
 */
export function firstSteps({ hasPortfolio, hasHome, skipped }: FirstStepsInput): FirstStepsView {
  const done = { have: hasPortfolio, month: hasHome === true };
  const open = FIRST_STEPS.filter((step) => !done[step] && !(step === 'month' && hasHome === null));
  return {
    ask: open.find((step) => !skipped.includes(step)) ?? null,
    skipped: open.filter((step) => skipped.includes(step)),
    done,
  };
}
