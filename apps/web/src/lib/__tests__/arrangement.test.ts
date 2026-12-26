import { describe, expect, it } from 'vitest';
import type { SecondSalaryResponse } from '../../contracts';
import { arrange, arrangementFacts, CLOSE_SHARE, type ArrangementFacts } from '../arrangement';

const home = (income: number, kept: number, total = income) => ({ monthlyIncomeMinor: income, savingsCapacityMinor: kept, totalIncomeMinor: total });

/** A person of 33, employed, keeping most of what they earn, with a portfolio of €20,000 that covers little of their costs. */
const facts = (overrides: Partial<ArrangementFacts> = {}): ArrangementFacts => ({
  employment: 'EMPLOYEE',
  birthYear: 1993,
  thisYear: 2026,
  home: home(320000, 200000),
  capitalMinor: 2_000_000,
  coversLiving: false,
  ...overrides,
});

describe('arrange: who starts with what', () => {
  it.each([
    ['most people', {}, 'PAYS'],
    ['someone whose age nobody knows', { birthYear: null }, 'PAYS'],
    ['someone who turns 30 this year', { birthYear: 1996 }, 'PAYS'],
    ['someone of 28 who gave their year of birth', { birthYear: 1998 }, 'OWN'],
    ['someone with a portfolio under €1,000', { capitalMinor: 99_999 }, 'OWN'],
    ['someone whose fixed costs are above their income', { home: home(150000, -20000) }, 'MONTH'],
    ['someone with no job paying now', { home: home(0, -90000, 500000) }, 'MONTH'],
    ['someone between jobs', { employment: 'UNEMPLOYED' }, 'MONTH'],
    ['a student', { employment: 'STUDENT', birthYear: 2004 }, 'MONTH'],
    ['a retired person', { employment: 'RETIRED', home: home(100000, -5000) }, 'PAYS'],
    ['someone whose portfolio already covers their costs', { coversLiving: true, home: home(0, -90000, 500000) }, 'PAYS'],
  ] as const)('%s', (_who, overrides, first) => {
    expect(arrange(facts(overrides))).toBe(first);
  });

  it('puts the month before what a young person or a small portfolio would get', () => {
    expect(arrange(facts({ birthYear: 2000, capitalMinor: 0, home: home(150000, -1) }))).toBe('MONTH');
  });

  it('does not call an income nobody has given "no income": rent alone says nothing about what comes in', () => {
    expect(arrange(facts({ home: home(0, -90000, 0) }))).toBe('PAYS');
    expect(arrange(facts({ home: null }))).toBe('PAYS');
  });

  it('keeps the month first while what is kept is only just above nothing, and only if it was first', () => {
    const thin = facts({ home: home(200000, 200000 * CLOSE_SHARE - 1) });

    expect(arrange(thin, 'MONTH')).toBe('MONTH');
    expect(arrange(thin, 'PAYS')).toBe('PAYS');
    expect(arrange(thin)).toBe('PAYS');
    expect(arrange(facts({ home: home(200000, 200000 * CLOSE_SHARE) }), 'MONTH')).toBe('PAYS');
  });
});

describe('arrangementFacts', () => {
  const salary = (reached: boolean, capitalMinor = 5_000_000) =>
    ({ capitalMinor, milestones: [{ id: 3, kind: 'LIVING_COST', reached }] }) as unknown as SecondSalaryResponse;

  it('reads the profile, the home and the payout', () => {
    const sources = { profile: { employmentStatus: 'STUDENT' as const, birthYear: 2001 }, phase: home(1, 1), secondSalary: salary(true), netWorth: 1, thisYear: 2026 };

    expect(arrangementFacts(sources)).toEqual({ employment: 'STUDENT', birthYear: 2001, thisYear: 2026, home: home(1, 1), capitalMinor: 5_000_000, coversLiving: true });
    expect(arrangementFacts({ ...sources, secondSalary: salary(false) }).coversLiving).toBe(false);
  });

  it('takes the value on screen when the payout could not be read, and knows nothing rather than guessing', () => {
    const nothing = { profile: null, phase: null, secondSalary: null, thisYear: 2026 };

    expect(arrangementFacts({ ...nothing, netWorth: 999.99 })).toMatchObject({ capitalMinor: 99_999, coversLiving: false, employment: null, birthYear: null });
    expect(arrangementFacts({ ...nothing, netWorth: null }).capitalMinor).toBeNull();
  });
});
