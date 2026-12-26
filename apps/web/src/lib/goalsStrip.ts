import { describeSecondSalary } from '../components/describeSecondSalary';
import type { SecondSalaryResponse, TimelineEntryDto } from '../contracts';
import type { Translate } from '../i18n/translate';
import { formatMinor, formatUpTo } from './money';

/** Under this portfolio value (in minor units: 1,000 in the portfolio's currency) "could pay about €1.51 a month" is true but noise. */
export const MIN_PORTFOLIO_FOR_PAYOUT_MINOR = 100_000;

/** A whole unit of a currency, in minor units. */
const UNIT_MINOR = 100;

export interface GoalCard {
  key: 'keep' | 'pays';
  label: string;
  /** The amount or share that leads the card, already written for its currency and language; null when there is none. */
  figure: string | null;
  /** What the figure is: "a month", "short each month", "of your monthly living costs". */
  unit: string | null;
  /** How full the card's bar is, from 0 to 1; null when there is nothing to fill it against. */
  progress: number | null;
  /** What the bar measures, or why there is none. */
  caption: string | null;
  /** A line under it: what keeping could add to the payout. */
  note: string | null;
  /** Where the figure comes from, read from a "?" beside it; null when the figure needs none. */
  help: string | null;
}

/** What the strip says: its cards, or one quiet prompt when there is no home and income to speak from. */
export type GoalsStripView = { kind: 'prompt' } | { kind: 'goals'; cards: GoalCard[] };

export interface GoalsStripInput {
  /** The home lived in today (null when there is none). */
  phase: TimelineEntryDto | null;
  secondSalary: SecondSalaryResponse | null;
}

export interface GoalsLayout {
  /** Which card leads the strip. */
  first?: GoalCard['key'];
  /** The amount the portfolio could pay is already said above the strip: its card says the share instead. */
  amountAbove?: boolean;
}

/** Whether what the portfolio could pay is worth saying at all. */
export const payoutWorthSaying = (secondSalary: SecondSalaryResponse | null): secondSalary is SecondSalaryResponse =>
  secondSalary !== null && secondSalary.secondSalaryMinor > 0 && secondSalary.capitalMinor >= MIN_PORTFOLIO_FOR_PAYOUT_MINOR;

/** Where "could pay each month" comes from, as a sum of the person's own figures: capital × yield ÷ 12, as the server does it. */
export function payoutHelp({ capitalMinor, secondSalaryMinor, annualYield, currency }: SecondSalaryResponse, t: Translate, locale: string): string {
  return t('payout.help', {
    yield: formatUpTo(annualYield * 100, 1, locale),
    capital: formatMinor(capitalMinor, currency, locale),
    amount: formatMinor(secondSalaryMinor, currency, locale),
  });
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
    note: null,
    help: null,
  };
}

/**
 * A year of what is kept, at the yield the card states, paid a month: kept × 12 × yield ÷ 12, in whole units. Only for
 * someone who keeps something, in the portfolio's currency (nothing is converted), and only when it comes to a whole unit.
 */
function yearAhead({ savingsCapacityMinor: kept, currency }: TimelineEntryDto, { annualYield, currency: portfolio }: SecondSalaryResponse, t: Translate, locale: string): string | null {
  if (kept <= 0 || currency !== portfolio) return null;
  const adds = Math.round((kept * annualYield) / UNIT_MINOR) * UNIT_MINOR;
  return adds > 0 ? t('goals.pays.yearAhead', { amount: formatMinor(adds, currency, locale) }) : null;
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

/** Rounded down and capped at all of it; "<1%" rather than a zero. */
function shareFigure(fraction: number): string {
  const percent = Math.floor(fraction * 100);
  return percent >= 1 ? `${Math.min(100, percent)}%` : '<1%';
}

/** The share that stands in for the amount once the amount is said above: of the living costs, else of the person's target. */
function shareOf(secondSalary: SecondSalaryResponse, t: Translate, locale: string): Pick<GoalCard, 'figure' | 'unit' | 'progress' | 'caption'> {
  const { target, currency, gap, milestones } = secondSalary;
  const livingCosts = milestones.find(({ kind }) => kind === 'LIVING_COST');
  if (livingCosts) return { figure: shareFigure(livingCosts.progress), unit: t('goals.pays.shareUnit'), progress: Math.min(1, livingCosts.progress), caption: null };
  if (target) {
    const unit = t('goals.pays.target', { amount: formatMinor(target.monthlyMinor, currency, locale) });
    return { figure: shareFigure(target.progress), unit, progress: target.progress, caption: null };
  }
  return { figure: null, unit: null, progress: null, caption: gap ? describeSecondSalary(secondSalary, locale, t).covers : null };
}

function paysCard(phase: TimelineEntryDto, secondSalary: SecondSalaryResponse, amountAbove: boolean, t: Translate, locale: string): GoalCard {
  const body = amountAbove
    ? shareOf(secondSalary, t, locale)
    : {
        figure: formatMinor(secondSalary.secondSalaryMinor, secondSalary.currency, locale),
        unit: t('goals.pays.unit', { yield: formatUpTo(secondSalary.annualYield * 100, 1, locale) }),
        ...against(secondSalary, t, locale),
      };
  // The amount is explained where it is read: said above the strip, the "?" goes with it.
  const help = amountAbove ? null : payoutHelp(secondSalary, t, locale);
  return { key: 'pays', label: t('goals.label.pays'), ...body, note: yearAhead(phase, secondSalary, t, locale), help };
}

/**
 * The home screen's strip about the person's own life: what they keep each month and what the portfolio could pay
 * (the yield said aloud). Goals live on the profile page. The server did the maths; this only words it.
 * Without a home and an income it is one quiet prompt, never a figure of zero.
 */
export function goalsStrip({ phase, secondSalary }: GoalsStripInput, t: Translate, locale: string, { first = 'keep', amountAbove = false }: GoalsLayout = {}): GoalsStripView {
  if (!phase || phase.monthlyIncomeMinor <= 0) return { kind: 'prompt' };
  const cards = [keepCard(phase, t, locale)];

  if (payoutWorthSaying(secondSalary)) {
    const pays = paysCard(phase, secondSalary, amountAbove, t, locale);
    // Once the amount is said above, a card with nothing of its own to add is left out.
    if (pays.figure !== null || pays.caption !== null || pays.note !== null) cards[first === 'pays' ? 'unshift' : 'push'](pays);
  }

  return { kind: 'goals', cards };
}
