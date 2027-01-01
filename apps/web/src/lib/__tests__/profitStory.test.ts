import { describe, it, expect } from 'vitest';
import type { ProfitStory, StoryHolding } from '../../contracts';
import { translatorFor } from '../../i18n/translate';
import { describeProfitStory } from '../profitStory';

const holding = (symbol: string, profit: number, stillHeld = true): StoryHolding => ({ symbol, name: symbol, profit, stillHeld });

const story = (facts: Partial<ProfitStory>): ProfitStory => ({ contributors: [], mostlyOne: null, detractor: null, index: null, ...facts });
const base = story({ contributors: [holding('Apple', 60000), holding('S&P 500 fund', 34000)], detractor: holding('Nvidia', -44000) });

describe('describeProfitStory: the words', () => {
  const t = translatorFor('en');
  const money = (amount: number) => `€${Math.abs(Math.round(amount))}`;
  const list = (names: string[]) => names.join(' and ');
  const words = { t, money, list };

  it('names the contributors with what they made, and the one that lost', () => {
    const told = base;
    expect(describeProfitStory(told, words)).toBe('Apple and S&P 500 fund made €94000. Nvidia is down €44000.');
  });

  it('uses the singular for one contributor', () => {
    const told = story({ contributors: [holding('A', 500)], detractor: holding('B', -3000) });
    expect(describeProfitStory(told, words)).toBe('A made €500. B is down €3000.');
  });

  it('says a sold asset lost, not that it is down', () => {
    const told = story({ contributors: [holding('A', 100000), holding('B', 20000)], detractor: holding('C', -6000, false) });
    expect(describeProfitStory(told, words)).toContain('C lost €6000.');
  });

  it('says "most of your profit comes from one holding" instead of two names', () => {
    const told = story({ mostlyOne: holding('A', 80000) });
    expect(describeProfitStory(told, words)).toBe('Most of your profit comes from one holding: A.');
  });

  it('says the index would be worth less or more, never red or blue, with fees and tax named', () => {
    const less = { ...base, index: { difference: 23, same: false } };
    expect(describeProfitStory(less, words)).toContain('The same money in a world index fund would be worth €23 less today, before fees and tax.');
    const more = { ...base, index: { difference: -30, same: false } };
    expect(describeProfitStory(more, words)).toContain('would be worth €30 more today, before fees and tax.');
  });

  it('says "about the same" when the gap is under 1% of the value', () => {
    const told = { ...base, index: { difference: 5, same: true } };
    expect(describeProfitStory(told, words)).toContain('would be worth about the same today, before fees and tax.');
  });

  it('never calls anything a mistake', () => {
    const told = { ...base, index: { difference: -30, same: false } };
    expect(describeProfitStory(told, words).toLowerCase()).not.toContain('mistake');
  });

  it('is written in Argentine Spanish with the verb in agreement', () => {
    const es = { ...words, t: translatorFor('es-AR'), list: (names: string[]) => names.join(' y ') };
    const told = base;
    expect(describeProfitStory(told, es)).toBe('Apple y S&P 500 fund ganaron €94000. Nvidia acumula una pérdida de €44000.');
  });
});
