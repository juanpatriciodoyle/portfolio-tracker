import { currentTranslator, type Translate } from '../i18n/translate';
import type { MessageKey } from '../i18n/catalogs';
import type { MilestoneDto, SecondSalaryGap, SecondSalaryResponse } from '../contracts';
import { displayLocale, formatMinor, formatPercent } from '../lib/money';

type MilestoneKind = MilestoneDto['kind'];

export interface SecondSalaryView {
  explanation: string;
  /** What the portfolio pays each month, e.g. "€1,000 / month". */
  income: string;
  /** The yearly return the figure rests on. */
  assumption: string;
  /** Which of the person's living costs that already covers, or why it cannot be said. */
  covers: string;
  /** The bar toward the target the person chose; null until they choose one. */
  target: {
    label: string;
    /** From 0 to 1. */
    fill: number;
    summary: string;
    reached: boolean;
    note: string;
  } | null;
}

/** The words that finish "of the way to covering ...". */
const COVERING: Record<MilestoneKind, MessageKey> = {
  UTILITIES_AND_SUBSCRIPTIONS: 'secondSalary.covering.UTILITIES_AND_SUBSCRIPTIONS',
  RENT: 'secondSalary.covering.RENT',
  LIVING_COST: 'secondSalary.covering.LIVING_COST',
};

const REACHED_TEXT: Record<MilestoneDto['id'], MessageKey> = {
  1: 'secondSalary.reached.1',
  2: 'secondSalary.reached.2',
  3: 'secondSalary.reached.3',
};

/** "About" this much more capital: to the nearest hundred, upwards, so the target is never promised a little early. */
const ABOUT_MINOR = 10_000;
/** What is missing each month is said in whole units. */
const UNIT_MINOR = 100;

const GAP_TEXT: Record<SecondSalaryGap, MessageKey> = {
  NO_CURRENT_PHASE: 'secondSalary.gap.NO_CURRENT_PHASE',
  NO_COSTS: 'secondSalary.gap.NO_COSTS',
  CURRENCY_MISMATCH: 'secondSalary.gap.CURRENCY_MISMATCH',
};

/** The nearest milestone still ahead: the cheapest one not reached. */
function nextMilestone(milestones: readonly MilestoneDto[]): MilestoneDto | undefined {
  return milestones.filter(({ reached }) => !reached).sort((a, b) => a.monthlyCostMinor - b.monthlyCostMinor)[0];
}

function describeCovers(result: SecondSalaryResponse, home: string, money: (amountMinor: number) => string, t: Translate): string {
  if (result.gap) return t(GAP_TEXT[result.gap]);
  const reached = result.milestones.find(({ id }) => id === result.reachedMilestone);
  if (reached) return t(REACHED_TEXT[reached.id], { amount: money(reached.monthlyCostMinor), city: home });
  const next = nextMilestone(result.milestones);
  if (!next) return '';
  const percent = Math.floor(next.progress * 100);
  const what = t(COVERING[next.kind]);
  return percent === 0 ? t('secondSalary.everyEuro', { what }) : t('secondSalary.wayThere', { percent, what });
}

/** Wording of the second-salary card. The server did the maths: this only decides how to show it. */
export function describeSecondSalary(
  result: SecondSalaryResponse,
  locale: string = displayLocale(),
  t: Translate = currentTranslator(),
  /** The city whose costs the figure is set against. */
  home: string = t('profile.yourHome')
): SecondSalaryView {
  const money = (amountMinor: number) => formatMinor(amountMinor, result.currency, locale);
  const income = t('secondSalary.perMonth', { amount: money(result.secondSalaryMinor) });
  const { target } = result;

  return {
    explanation: t('secondSalary.explanation'),
    income,
    assumption: t('secondSalary.assumes', { percent: formatPercent(result.annualYield, locale, 1) }),
    covers: describeCovers(result, home, money, t),
    target: target && {
      label: t('secondSalary.perMonth', { amount: money(target.monthlyMinor) }),
      fill: target.progress,
      summary: t('secondSalary.summary', { income, target: money(target.monthlyMinor) }),
      reached: target.reached,
      note: target.reached
        ? t('secondSalary.reached')
        : t('secondSalary.toGo', {
            monthly: money(Math.ceil(Math.max(0, target.monthlyMinor - result.secondSalaryMinor) / UNIT_MINOR) * UNIT_MINOR),
            capital: money(Math.ceil(Math.max(0, target.capitalNeededMinor - result.capitalMinor) / ABOUT_MINOR) * ABOUT_MINOR),
          }),
    },
  };
}
