import { describe, it, expect } from 'vitest';
import type { MilestoneDto, SecondSalaryResponse, TimelineEntryDto } from '../../contracts';
import { translatorFor } from '../../i18n/translate';
import { goalsStrip, MIN_PORTFOLIO_FOR_PAYOUT_MINOR } from '../goalsStrip';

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

describe('goalsStrip in Argentine Spanish', () => {
  it('speaks in voseo, with amounts written the Argentine way', () => {
    const es = translatorFor('es-AR');
    const view = goalsStrip({ phase: phase(), secondSalary: secondSalary() }, es, 'es-AR');
    expect(cards(view)[0]).toMatchObject({ figure: '€\u00a02.215', unit: 'por mes', caption: '69% de tus ingresos, después de los costos fijos' });
    expect(cards(view)[1]).toMatchObject({ unit: 'por mes con un 6% anual', caption: '100% de tus costos de vida mensuales' });
  });
});
