import type { CostTrend, SavingsTrend } from '../../contracts';
import { currentTranslator, type Translate } from '../../i18n/translate';
import { displayLocale, formatMinor, formatPercent, monthNames } from '../../lib/money';
import { CATEGORY_LABELS } from './labels';

export type PhaseTrend = CostTrend | (SavingsTrend & { previousName: string });

/** One sentence for a trend. The server works the numbers out; this only decides how they read. */
export function describeTrend(trend: PhaseTrend, currency: string, locale: string = displayLocale(), t: Translate = currentTranslator()): string {
  if ('changeMinor' in trend) {
    const month = monthNames('long', locale)[Number(trend.sinceMonth.slice(5)) - 1];
    const params = { amount: formatMinor(trend.changeMinor, currency, locale), month };
    const named = trend.biggestCategory ? { ...params, category: t(CATEGORY_LABELS[trend.biggestCategory]) } : null;
    if (trend.direction === 'rose') return named ? t('trend.costsRoseMost', named) : t('trend.costsRose', params);
    return named ? t('trend.costsFellMost', named) : t('trend.costsFell', params);
  }
  return t(trend.direction === 'up' ? 'trend.savingsUp' : 'trend.savingsDown', {
    to: formatPercent(trend.to, locale),
    from: formatPercent(trend.from, locale),
    name: trend.previousName,
  });
}
