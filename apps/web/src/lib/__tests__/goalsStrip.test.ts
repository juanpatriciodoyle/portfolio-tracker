import { describe, it, expect } from 'vitest';
import type { MilestoneDto, SecondSalaryResponse, TimelineEntryDto } from '../../contracts';
import { translatorFor } from '../../i18n/translate';
import { goalsStrip, MIN_PORTFOLIO_FOR_PAYOUT_MINOR, payoutHelp } from '../goalsStrip';

const t = translatorFor('en');

const phase = (overrides: Partial<TimelineEntryDto> = {}): TimelineEntryDto =>
  ({
    phaseId: 'p1',
    currency: 'EUR',
    monthlyIncomeMinor: 320000,
    savingsCapacityMinor: 221500,
    status: 'current',
    ...overrides,
  }) as TimelineEntryDto;

const livingCost = (overrides: Partial<MilestoneDto> = {}): MilestoneDto => ({
  id: 3,
  kind: 'LIVING_COST',
  monthlyCostMinor: 230000,
  capitalNeededMinor: 46000000,
  reached: true,
  progress: 1,
  ...overrides,
});

const secondSalary = (overrides: Partial<SecondSalaryResponse> = {}): SecondSalaryResponse => ({
  asOf: '2026-11-24',
  currency: 'EUR',
  capitalMinor: 46000000,
  annualYield: 0.06,
  secondSalaryMinor: 249500,
  milestones: [livingCost()],
  reachedMilestone: 3,
  gap: null,
  target: null,
  ...overrides,
});

const strip = (input: Partial<Parameters<typeof goalsStrip>[0]> = {}) => goalsStrip({ phase: phase(), secondSalary: secondSalary(), ...input }, t, 'en-US');

const cards = (view: ReturnType<typeof strip>) => (view.kind === 'goals' ? view.cards : []);
const pays = (overrides: Partial<SecondSalaryResponse> = {}) => cards(strip({ secondSalary: secondSalary(overrides) }))[1];

describe('goalsStrip: a prompt when there is nothing to say yet', () => {
  it('asks for the profile when no home is being lived in', () => {
    expect(strip({ phase: null })).toEqual({ kind: 'prompt' });
  });

  it('asks for the profile when the home has no income, never showing a zero', () => {
    expect(strip({ phase: phase({ monthlyIncomeMinor: 0 }) })).toEqual({ kind: 'prompt' });
  });
});

describe('goalsStrip: what you keep', () => {
  it('leads with the amount, and fills its bar with the share of the income that is kept', () => {
    expect(cards(strip())[0]).toEqual({
      key: 'keep',
      label: 'What you keep',
      figure: '€2,215',
      unit: 'a month',
      progress: 221500 / 320000,
      caption: '69% of your income, after fixed costs',
      note: null,
      help: null,
    });
  });

  it('is written in the currency of the home', () => {
    expect(cards(strip({ phase: phase({ currency: 'USD' }) }))[0].figure).toBe('$2,215');
  });

  it('says plainly when fixed costs are above the income, with no bar to fill', () => {
    expect(cards(strip({ phase: phase({ savingsCapacityMinor: -40000 }) }))[0]).toMatchObject({
      figure: '€400',
      unit: 'short each month',
      progress: null,
      caption: 'Your fixed costs are more than you earn.',
    });
  });
});

describe('goalsStrip: what the portfolio could pay', () => {
  it('says the amount with the 6% beside it, and that it covers all the living costs', () => {
    expect(pays()).toEqual({
      key: 'pays',
      label: 'What your portfolio could pay',
      figure: '€2,495',
      unit: 'a month at 6% a year',
      progress: 1,
      caption: '100% of your monthly living costs',
      note: 'A year of what you keep could add about €133 a month.',
      help: expect.stringContaining('€460,000 × 6% ÷ 12 = €2,495'),
    });
  });

  it('measures against the target the person chose, before the living costs', () => {
    expect(pays({ target: { monthlyMinor: 250000, progress: 0.998, reached: false, capitalNeededMinor: 50000000 } })).toMatchObject({
      progress: 0.998,
      caption: 'of your €2,500 a month target',
    });
  });

  it('fills only the part of the living costs it covers (rounded down)', () => {
    expect(pays({ milestones: [livingCost({ progress: 0.6249, reached: false })], reachedMilestone: 2 })).toMatchObject({
      progress: 0.62,
      caption: '62% of your monthly living costs',
    });
  });

  it('draws no bar when the coverage is under 1%', () => {
    expect(pays({ milestones: [livingCost({ progress: 0.004, reached: false })], reachedMilestone: null })).toMatchObject({ progress: null, caption: null });
  });

  it('draws no bar when the living costs are not known', () => {
    expect(pays({ milestones: [livingCost({ id: 2, kind: 'RENT' })], reachedMilestone: 2 })).toMatchObject({ progress: null, caption: null });
  });

  it('puts the reason in words when costs cannot be compared with the portfolio', () => {
    expect(pays({ gap: 'CURRENCY_MISMATCH', reachedMilestone: null, milestones: [] }).caption).toContain('Your costs are in another currency than your portfolio');
  });

  it('is left out instead of saying zero when the portfolio pays nothing', () => {
    expect(cards(strip({ secondSalary: secondSalary({ secondSalaryMinor: 0 }) })).map((card) => card.key)).toEqual(['keep']);
  });

  it('is not said of a tiny portfolio: a few euros a month is true but only noise', () => {
    const view = strip({ secondSalary: secondSalary({ capitalMinor: MIN_PORTFOLIO_FOR_PAYOUT_MINOR - 1, secondSalaryMinor: 151 }) });
    expect(cards(view).map((card) => card.key)).toEqual(['keep']);
  });

  it('is said from a portfolio of 1,000 up', () => {
    expect(MIN_PORTFOLIO_FOR_PAYOUT_MINOR).toBe(100000);
    const view = strip({ secondSalary: secondSalary({ capitalMinor: MIN_PORTFOLIO_FOR_PAYOUT_MINOR, secondSalaryMinor: 500 }) });
    expect(cards(view).map((card) => card.key)).toEqual(['keep', 'pays']);
  });

  it('is not waited for: the other card still shows', () => {
    expect(strip({ secondSalary: null })).toMatchObject({ kind: 'goals', cards: [{ key: 'keep' }] });
  });
});

describe('goalsStrip: what keeping could add', () => {
  const note = (input: Parameters<typeof strip>[0] = {}) => cards(strip(input)).find((card) => card.key === 'pays')?.note;

  it('is a year of what is kept, at the yield the card states, paid a month', () => {
    const view = { phase: phase({ savingsCapacityMinor: 125000 }), secondSalary: secondSalary({ annualYield: 0.04 }) };

    expect(note(view)).toBe('A year of what you keep could add about €50 a month.');
  });

  it.each([
    ['someone short each month', { phase: phase({ savingsCapacityMinor: -1 }) }],
    ['someone who keeps nothing', { phase: phase({ savingsCapacityMinor: 0 }) }],
    ['money kept in another currency than the portfolio’s: nothing is converted', { phase: phase({ currency: 'USD' }) }],
    ['so little that it would come to nothing', { phase: phase({ savingsCapacityMinor: 800 }) }],
  ])('is not said to %s', (_who, input) => {
    expect(note(input)).toBeNull();
  });
});

describe('goalsStrip: when the amount is already said above', () => {
  const above = (salary: Partial<SecondSalaryResponse> = {}, kept = 125000) =>
    cards(goalsStrip({ phase: phase({ savingsCapacityMinor: kept }), secondSalary: secondSalary({ annualYield: 0.04, ...salary }) }, t, 'en-US', { first: 'pays', amountAbove: true }));

  it('leads with that card, and says the share of the living costs, never the amount again', () => {
    const [first, second] = above({ milestones: [livingCost({ progress: 0.074, reached: false })], reachedMilestone: null });

    expect(first).toEqual({
      key: 'pays',
      label: 'What your portfolio could pay',
      figure: '7%',
      unit: 'of your monthly living costs',
      progress: 0.074,
      caption: null,
      note: 'A year of what you keep could add about €50 a month.',
      // The amount is said above the strip, so the "?" that explains it is there and not here.
      help: null,
    });
    expect(second.key).toBe('keep');
    expect(JSON.stringify(first)).not.toContain('2,495');
  });

  it('writes a share under 1% as such, not as nothing', () => {
    expect(above({ milestones: [livingCost({ progress: 0.004, reached: false })] })[0]).toMatchObject({ figure: '<1%', progress: 0.004 });
  });

  it('says all of it, never more', () => {
    expect(above({ milestones: [livingCost({ progress: 1 })] })[0].figure).toBe('100%');
  });

  it('falls back to the person’s own target when the living costs cannot be compared', () => {
    const target = { monthlyMinor: 250000, progress: 0.998, reached: false, capitalNeededMinor: 50000000 };

    expect(above({ target, milestones: [], gap: 'NO_COSTS' })[0]).toMatchObject({ figure: '99%', unit: 'of your €2,500 a month target', progress: 0.998 });
  });

  it('says why there is no share, and keeps the line about keeping', () => {
    const [first] = above({ milestones: [], gap: 'CURRENCY_MISMATCH', reachedMilestone: null });

    expect(first).toMatchObject({ key: 'pays', figure: null, unit: null, progress: null, note: 'A year of what you keep could add about €50 a month.' });
    expect(first.caption).toContain('Your costs are in another currency than your portfolio');
  });

  it('leaves the card out when it has nothing of its own to say', () => {
    expect(above({ milestones: [livingCost({ id: 2, kind: 'RENT' })] }, -1).map((card) => card.key)).toEqual(['keep']);
  });

  it('can lead with the portfolio’s card while the amount stays in it', () => {
    const view = goalsStrip({ phase: phase(), secondSalary: secondSalary() }, t, 'en-US', { first: 'pays' });

    expect(cards(view).map((card) => card.key)).toEqual(['pays', 'keep']);
    expect(cards(view)[0].figure).toBe('€2,495');
  });
});

describe('goalsStrip in Argentine Spanish', () => {
  it('speaks in voseo, with amounts written the Argentine way', () => {
    const es = translatorFor('es-AR');
    const view = goalsStrip({ phase: phase(), secondSalary: secondSalary() }, es, 'es-AR');
    expect(cards(view)[0]).toMatchObject({ figure: '€\u00a02.215', unit: 'por mes', caption: '69% de tus ingresos, después de los costos fijos' });
    expect(cards(view)[1]).toMatchObject({
      unit: 'por mes con un 6% anual',
      caption: '100% de tus costos de vida mensuales',
      note: 'Un año de lo que te queda podría sumar unos €\u00a0133 por mes.',
    });
  });
});

describe('payoutHelp: where the monthly amount comes from', () => {
  const salary = secondSalary({ capitalMinor: 55_871_00, annualYield: 0.04, secondSalaryMinor: 186_24 });

  it('writes the sum in the person\'s own figures', () => {
    expect(payoutHelp(salary, t, 'en-US')).toBe(
      'Your total value at 4% a year, split over 12 months: €55,871 × 4% ÷ 12 = €186.24. The 4% is an assumption, the same for everyone, before tax. An estimate, not a promise.',
    );
  });

  it('says it in Argentine Spanish, with its own separators', () => {
    expect(payoutHelp(salary, translatorFor('es-AR'), 'es-AR')).toContain('55.871 × 4% ÷ 12 = ');
  });
});
