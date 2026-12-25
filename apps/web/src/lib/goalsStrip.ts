import { describeSecondSalary } from '../components/describeSecondSalary';
import type { SecondSalaryResponse, TimelineEntryDto } from '../contracts';
import type { Translate } from '../i18n/translate';
import { formatMinor, formatUpTo } from './money';

/** Under this portfolio value (in minor units: 1,000 in the portfolio's currency) "could pay about €1.51 a month" is true but noise. */
export const MIN_PORTFOLIO_FOR_PAYOUT_MINOR = 100_000;

export interface GoalCard {
  key: 'keep' | 'pays';
  label: string;
  /** The amount that leads the card, already written for its currency and language. */
  figure: string;
  /** What the amount is: "a month", "short each month". */
  unit: string;
  /** How full the card's bar is, from 0 to 1; null when there is nothing to fill it against. */
  progress: number | null;
  /** What the bar measures, or why there is none. */
  caption: string | null;
}

/** What the strip says: its cards, or one quiet prompt when there is no home and income to speak from. */
export type GoalsStripView = { kind: 'prompt' } | { kind: 'goals'; cards: GoalCard[] };

export interface GoalsStripInput {
  /** The home lived in today (null when there is none). */
  phase: TimelineEntryDto | null;
  secondSalary: SecondSalaryResponse | null;
}

function keepCard({ savingsCapacityMinor: kept, monthlyIncomeMinor: income, currency }: TimelineEntryDto, t: Translate, locale: string): GoalCard {
  const short = kept < 0;
  const share = short ? null : Math.min(1, kept / income);
  return {
    key: 'keep',
    label: t('goals.label.keep'),
    figure: formatMinor(Math.abs(kept), currency, locale),
    unit: t(short ? 'goals.unit.short' : 'goals.unit.month'),
    progress: share,
    caption: share === null ? t('goals.shortfall.note') : t('goals.keep.share', { percent: Math.round(share * 100) }),
  };
}

/** What the bar of the second card is measured against: the person's own target first, else their living costs. */
function against(secondSalary: SecondSalaryResponse, t: Translate, locale: string): Pick<GoalCard, 'progress' | 'caption'> {
  const { target, currency, gap, milestones } = secondSalary;
  if (target) return { progress: target.progress, caption: t('goals.pays.target', { amount: formatMinor(target.monthlyMinor, currency, locale) }) };
  if (gap) return { progress: null, caption: describeSecondSalary(secondSalary, locale, t).covers };
  const livingCosts = milestones.find(({ kind }) => kind === 'LIVING_COST');
  // Rounded down, and left unsaid under 1%: "0% of your living costs" says nothing.
  const percent = livingCosts ? Math.floor(livingCosts.progress * 100) : 0;
  return percent >= 1 ? { progress: Math.min(1, percent / 100), caption: t('goals.pays.covers', { percent }) } : { progress: null, caption: null };
}

function paysCard(secondSalary: SecondSalaryResponse, t: Translate, locale: string): GoalCard {
  return {
    key: 'pays',
    label: t('goals.label.pays'),
    figure: formatMinor(secondSalary.secondSalaryMinor, secondSalary.currency, locale),
    unit: t('goals.pays.unit', { yield: formatUpTo(secondSalary.annualYield * 100, 1, locale) }),
    ...against(secondSalary, t, locale),
  };
}

/**
 * The home screen's strip about the person's own life: what they keep each month and what the portfolio could pay
 * (the yield said aloud). Goals live on the profile page. The server did the maths; this only words it.
 * Without a home and an income it is one quiet prompt, never a figure of zero.
 */
export function goalsStrip({ phase, secondSalary }: GoalsStripInput, t: Translate, locale: string): GoalsStripView {
  if (!phase || phase.monthlyIncomeMinor <= 0) return { kind: 'prompt' };
  const cards = [keepCard(phase, t, locale)];

  if (secondSalary && secondSalary.secondSalaryMinor > 0 && secondSalary.capitalMinor >= MIN_PORTFOLIO_FOR_PAYOUT_MINOR) {
    cards.push(paysCard(secondSalary, t, locale));
  }

  return { kind: 'goals', cards };
}
