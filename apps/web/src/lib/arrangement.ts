/**
 * What Home puts first for a person before they move anything: what the portfolio could pay, the month, or what they own.
 * Pure: it reads the figures and never changes them.
 */
import type { EmploymentStatus, ProfileData, SecondSalaryResponse, TimelineEntryDto } from '../contracts';
import { MIN_PORTFOLIO_FOR_PAYOUT_MINOR } from './goalsStrip';

export const ARRANGEMENTS = ['PAYS', 'MONTH', 'OWN'] as const;
export type Arrangement = (typeof ARRANGEMENTS)[number];

/** Under this age, taken from the year of birth given in Profile, what a person owns comes first. Unknown counts as older. */
export const YOUNG_UNDER = 30;

/** Once the month comes first it stays first until what is kept passes this share of the income: no flipping back and forth. */
export const CLOSE_SHARE = 0.05;

export interface ArrangementFacts {
  employment: EmploymentStatus | null;
  birthYear: number | null;
  thisYear: number;
  /** The home lived in today; null when there is none. */
  home: Pick<TimelineEntryDto, 'monthlyIncomeMinor' | 'savingsCapacityMinor' | 'totalIncomeMinor'> | null;
  /** What the portfolio is worth, in minor units; null when it is not known. */
  capitalMinor: number | null;
  /** The portfolio could already pay every monthly cost. */
  coversLiving: boolean;
}

export interface ArrangementSources {
  profile: Pick<ProfileData, 'employmentStatus' | 'birthYear'> | null;
  phase: ArrangementFacts['home'];
  secondSalary: Pick<SecondSalaryResponse, 'capitalMinor' | 'milestones'> | null;
  /** The portfolio's value in its currency, for when the payout could not be read; null when unknown too. */
  netWorth: number | null;
  thisYear: number;
}

/** The facts as the decision reads them, from the answers a screen holds. */
export function arrangementFacts({ profile, phase, secondSalary, netWorth, thisYear }: ArrangementSources): ArrangementFacts {
  return {
    employment: profile?.employmentStatus ?? null,
    birthYear: profile?.birthYear ?? null,
    thisYear,
    home: phase,
    capitalMinor: secondSalary?.capitalMinor ?? (netWorth === null ? null : Math.round(netWorth * 100)),
    coversLiving: secondSalary?.milestones.some(({ kind, reached }) => kind === 'LIVING_COST' && reached) ?? false,
  };
}

/** Whether the month comes first: little or nothing is left of it, or a person's work says it is what counts now. */
function monthComesFirst({ home, employment }: ArrangementFacts, previous: Arrangement | null): boolean {
  if (home && home.monthlyIncomeMinor > 0) {
    if (home.savingsCapacityMinor < 0) return true;
    if (previous === 'MONTH' && home.savingsCapacityMinor < home.monthlyIncomeMinor * CLOSE_SHARE) return true;
  }
  // Nothing comes in now although it did. A person who never said what comes in is not counted as having no income.
  if (home && home.monthlyIncomeMinor <= 0 && home.totalIncomeMinor > 0) return true;
  return employment === 'UNEMPLOYED' || employment === 'STUDENT';
}

/** `previous` is what was first last time on this device: it only steadies the choice when income and costs are close. */
export function arrange(facts: ArrangementFacts, previous: Arrangement | null = null): Arrangement {
  if (facts.employment === 'RETIRED' || facts.coversLiving) return 'PAYS';
  if (monthComesFirst(facts, previous)) return 'MONTH';
  if (facts.birthYear !== null && facts.thisYear - facts.birthYear < YOUNG_UNDER) return 'OWN';
  if (facts.capitalMinor !== null && facts.capitalMinor < MIN_PORTFOLIO_FOR_PAYOUT_MINOR) return 'OWN';
  return 'PAYS';
}
