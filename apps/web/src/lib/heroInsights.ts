import type { PortfolioHistoryResponse } from '../contracts';
import type { Translate } from '../i18n/translate';
import type { PositionItem, SoldAssetItem } from './holdingsRows';
import { currencyExponent, formatMinor } from './money';
import { describeProfitStory, profitStory, storyHoldings, worldIndexComparison } from './profitStory';

export interface HeroInsightsInput {
  positions: readonly PositionItem[];
  soldAssets: readonly SoldAssetItem[];
  /** The profit of the whole history, before inflation. */
  totalProfit: number;
  pricesAvailable: boolean;
  history: PortfolioHistoryResponse;
  isRealInflationMode: boolean;
  currency: string;
  locale: string;
  t: Translate;
  today: Date;
}

/**
 * What drove the profit since the start, in one or two plain sentences; null when there is nothing worth saying. It is read
 * inside "How this adds up", which speaks about the whole history whatever period the chart shows. While the inflation switch
 * is on the hero shows adjusted figures, which the holdings' own profits are not: then nothing is said.
 */
export function heroInsights(input: HeroInsightsInput): string | null {
  if (input.isRealInflationMode) return null;

  const story = profitStory({
    holdings: storyHoldings(input.positions, input.soldAssets),
    totalProfit: input.totalProfit,
    pricesAvailable: input.pricesAvailable,
    indexComparison: worldIndexComparison(input.history, input.today),
  });
  if (!story) return null;

  const list = new Intl.ListFormat(input.locale, { style: 'long', type: 'conjunction' });
  return describeProfitStory(story, {
    t: input.t,
    money: (amount) => formatMinor(Math.round(amount) * 10 ** currencyExponent(input.currency), input.currency, input.locale),
    list: (names) => list.format(names),
  });
}
