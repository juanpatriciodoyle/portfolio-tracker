import { describe, expect, it } from 'vitest';
import { translateEnglish as t, translatorFor } from '../../../i18n/translate';
import { describeTrend } from '../phaseTrend';

describe('describeTrend', () => {
  it('words a cost trend with the amount and the month, and names the category when there is one', () => {
    expect(describeTrend({ direction: 'rose', changeMinor: 3700, sinceMonth: '2026-08', biggestCategory: 'INTERNET' }, 'EUR', 'en-GB', t)).toBe(
      'Your bills rose €37 a month since August. Internet is most of it.'
    );
    expect(describeTrend({ direction: 'fell', changeMinor: 3000, sinceMonth: '2026-08', biggestCategory: null }, 'EUR', 'en-GB', t)).toBe('Your bills fell €30 a month since August.');
  });

  it('words a savings trend against the previous home', () => {
    expect(describeTrend({ direction: 'up', from: 0.58, to: 0.69, previousName: 'Barcelona' }, 'EUR', 'en-GB', t)).toBe('You keep 69% after fixed costs, up from 58% in Barcelona.');
    expect(describeTrend({ direction: 'down', from: 0.58, to: 0.4, previousName: 'Barcelona' }, 'EUR', 'en-GB', t)).toBe('You keep 40% after fixed costs, down from 58% in Barcelona.');
  });

  it('speaks Argentine Spanish', () => {
    const es = translatorFor('es-AR');

    expect(describeTrend({ direction: 'rose', changeMinor: 3700, sinceMonth: '2026-08', biggestCategory: null }, 'EUR', 'es-AR', es)).toMatch(/^Tus facturas subieron .*37.* por mes desde agosto\.$/);
  });
});
