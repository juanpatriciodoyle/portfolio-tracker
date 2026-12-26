import type { SecondSalaryResponse, TimelineEntryDto } from '../contracts';
import type { LoadStatus } from '../lib/apiErrors';
import { useCurrentPhase } from './useCurrentPhase';
import { useSecondSalary } from './useSecondSalary';

export interface HomeGoals {
  /** The home screen has what it needs to speak: the answers are in (or have failed) and the home is known. */
  ready: boolean;
  /** Where reading the home lived in today stands: until it is read, nobody is asked for it. */
  home: LoadStatus;
  phase: TimelineEntryDto | null;
  secondSalary: SecondSalaryResponse | null;
  /** How many reads of each have come back, so a visit can tell its own answers from the last visit's. */
  answers: readonly number[];
}

/**
 * What the goals strip on Home is made of: the home lived in today and what the portfolio could pay.
 * Without the home there is nothing to say, so it is not ready; the portfolio answer may fail and the strip speaks with the other.
 */
export function useHomeGoals(enabled: boolean, version: unknown): HomeGoals {
  const home = useCurrentPhase(enabled, version);
  const salary = useSecondSalary(enabled, version);

  return {
    ready: home.status === 'ready' && salary.status !== 'loading',
    home: home.status,
    phase: home.phase,
    secondSalary: salary.secondSalary,
    answers: [home.answers, salary.answers],
  };
}
