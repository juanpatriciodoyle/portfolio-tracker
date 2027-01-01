import type { ProfitStory } from '../contracts';
import type { Translate } from '../i18n/translate';
import { currencyExponent, formatMinor } from './money';
import { describeProfitStory } from './profitStory';

export interface HeroInsightsInput {
  /** What drove the profit since the start, as the server found it. */
  story: ProfitStory | null;
  isRealInflationMode: boolean;
  currency: string;
  locale: string;
  t: Translate;
}

/**
 * What drove the profit since the start, in one or two plain sentences; null when there is nothing worth saying. It is read
 * inside "How this adds up", which speaks about the whole history whatever period the chart shows. While the inflation switch
 * is on the hero shows adjusted figures, which the holdings' own profits are not: then nothing is said.
 */
export function heroInsights({ story, isRealInflationMode, currency, locale, t }: HeroInsightsInput): string | null {
  if (isRealInflationMode || !story) return null;

  const list = new Intl.ListFormat(locale, { style: 'long', type: 'conjunction' });
  return describeProfitStory(story, {
    t,
    money: (amount) => formatMinor(Math.round(amount) * 10 ** currencyExponent(currency), currency, locale),
    list: (names) => list.format(names),
  });
}
