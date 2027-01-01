import { describe, it, expect } from 'vitest';
import type { ProfitStory } from '../../contracts';
import { translatorFor } from '../../i18n/translate';
import { heroInsights, type HeroInsightsInput } from '../heroInsights';

const holding = (name: string, profit: number) => ({ symbol: name, name, profit, stillHeld: true });

const found: ProfitStory = { contributors: [holding('Apple', 1500), holding('Vanguard', 800)], mostlyOne: null, detractor: holding('Nvidia', -2000), index: null };

const input = (overrides: Partial<HeroInsightsInput> = {}): HeroInsightsInput => ({
  story: found,
  isRealInflationMode: false,
  currency: 'EUR',
  locale: 'en-US',
  t: translatorFor('en'),
  ...overrides,
});

describe('heroInsights', () => {
  it('tells what drove the profit, in plain words', () => {
    expect(heroInsights(input())).toBe('Apple and Vanguard made €2,300. Nvidia is down €2,000.');
  });

  it('writes the names the way the language joins them', () => {
    expect(heroInsights(input({ locale: 'es-AR', t: translatorFor('es-AR') }))).toContain('Apple y Vanguard ganaron');
  });

  it('has no story while the inflation switch is on: the holdings are not adjusted, the hero is', () => {
    expect(heroInsights(input({ isRealInflationMode: true }))).toBeNull();
  });

  it('has no story when the server found nothing worth saying', () => {
    expect(heroInsights(input({ story: null }))).toBeNull();
  });
});
