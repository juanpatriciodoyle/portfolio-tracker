import React, { useId, useState } from 'react';
import { staggerStyle } from '../lib/stagger';
import { ChevronDown } from 'lucide-react';
import type { ReportingPeriod } from '../lib/period';
import { HelpTip } from './HelpTip';
import RollingFigure from './RollingFigure';
import { useGlide } from '../hooks/useGlide';
import { dataLabel } from '../i18n/dataLabels';
import { useTranslation } from '../i18n/useTranslation';
import { heroSummary, type HeroFigures, type HeroSummary } from '../lib/heroSummary';
import { formatMinor, formatMoney, formatUpTo, gainPercentFigure, moneyFigure } from '../lib/money';

export type { HeroFigures };

interface HeroMetricsProps {
  figures: HeroFigures;
  period: ReportingPeriod;
  periodGain: number;
  periodPercent: number;
  /** The figure of the chosen dates is not here yet: its place is held, unseen. */
  periodPending?: boolean;
  currency: string;
  isRealInflationMode: boolean;
  country: string;
  /** True until the first answer from the server: the hero holds its place instead of showing zeros as results. */
  loading?: boolean;
  /** The figures were already known when the screen opened (kept from the last visit): they appear in place, with no entrance. */
  settled?: boolean;
  /** What drove the profit, in a sentence or two (null when there is nothing worth saying): it is read inside "How this adds up", after the total. */
  story?: string | null;
  /**
   * What the portfolio could pay, in the empty place under the profit when it comes first for this person (null: not here).
   * `'waiting'` holds the place while it is read, so nothing below moves when it arrives.
   */
  payout?: Payout | 'waiting' | null;
}

export interface Payout {
  amountMinor: number;
  currency: string;
  /** The yearly yield it rests on, as a fraction: said beside the amount. */
  annualYield: number;
  /** Where the amount comes from, in the person's own figures: read from the "?" beside its name. */
  help: string;
}

const toneClass = (amount: number) => (amount >= 0 ? 'is-positive' : 'is-negative');

interface MoneyProps {
  amount: number;
  currency: string;
  signed?: boolean;
  /** Draw the cents smaller and quieter: the whole amount is what the eye should read. */
  quietCents?: boolean;
  settled?: boolean;
}

/** An amount that rolls into place. */
function Money({ amount, currency, signed = false, quietCents = false, settled = false }: MoneyProps) {
  return <RollingFigure figure={moneyFigure(amount, currency, { signed })} quietCents={quietCents} settled={settled} />;
}

function GainBreakdown({ parts, total, since, currency, story }: HeroSummary['ledger'] & { currency: string; story: string | null }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const { glide } = useGlide();
  const panelId = useId();
  const money = (amount: number) => formatMoney(amount, currency, { signed: true });

  return (
    <div className="hero__explain hero__enter" style={staggerStyle(3)}>
      <button
        type="button"
        className="hero__toggle"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => {
          glide();
          setOpen((value) => !value);
        }}
      >
        {t('hero.howItAddsUp')}
        <ChevronDown size={14} aria-hidden="true" />
      </button>
      <div id={panelId} className="hero__breakdown" data-open={open} inert={!open}>
        <div className="hero__breakdown-inner">
          <ul className="hero__parts">
            {parts.map((part) => (
              <li key={part.key} className="hero__part">
                <span className="hero__part-name">
                  {part.label}
                  <small>{part.meaning}</small>
                </span>
                <span className={`hero__part-amount ${toneClass(part.amount)}`}>{money(part.amount)}</span>
              </li>
            ))}
            <li className="hero__part hero__part--total">
              <span className="hero__part-name">
                {t('hero.totalProfit')} · {since}
              </span>
              <span className={`hero__part-amount ${toneClass(total)}`}>{money(total)}</span>
            </li>
          </ul>
          {story && <p className="hero__story">{story}</p>}
        </div>
      </div>
    </div>
  );
}

/** Under the profit, in the row the total value uses for holdings and cash. */
function PayoutLine({ payout }: { payout: Payout | 'waiting' }) {
  const { t } = useTranslation();
  const waiting = payout === 'waiting';
  return (
    <dl className="hero__split hero__payout" aria-hidden={waiting || undefined}>
      <div>
        <dt>
          {t('payout.label')}
          {payout !== 'waiting' && <HelpTip term={t('payout.label')} text={payout.help} />}
        </dt>
        <dd>
          {payout === 'waiting' ? (
            '\u00a0'
          ) : (
            <span className="hero__payout-figure">
              {formatMinor(payout.amountMinor, payout.currency)} <small>{t('payout.yield', { yield: formatUpTo(payout.annualYield * 100, 1) })}</small>
            </span>
          )}
        </dd>
      </div>
    </dl>
  );
}

function HeroSkeleton() {
  return (
    <div className="hero__skeleton" aria-hidden="true">
      {[0, 1].map((block) => (
        <div key={block} className="hero__skeleton-block">
          <span className="hero__skeleton-line hero__skeleton-line--label" />
          <span className="hero__skeleton-line hero__skeleton-line--amount" />
          <span className="hero__skeleton-line hero__skeleton-line--gain" />
        </div>
      ))}
    </div>
  );
}

/**
 * The home screen's answer to "how am I doing?": what everything is worth, and what it has earned, side by side.
 * Each figure carries its two parts on one quiet line and one fold-out that adds the profit up.
 */
export const HeroMetrics: React.FC<HeroMetricsProps> = ({
  figures,
  period,
  periodGain,
  periodPercent,
  periodPending = false,
  currency,
  isRealInflationMode,
  country,
  loading = false,
  settled = false,
  story = null,
  payout = null,
}) => {
  const { t } = useTranslation();
  const summary = heroSummary({ figures, period, periodGain, periodPercent, isRealInflationMode }, t);
  const money = (amount: number) => formatMoney(amount, currency);
  const { totalValue, gain } = summary;
  // Hidden rather than removed: nothing moves, and no stand-in figure is read or seen.
  const pendingStyle: React.CSSProperties | undefined = periodPending && period !== 'All' ? { visibility: 'hidden' } : undefined;

  const body = () => {
    if (loading) return <HeroSkeleton />;
    return (
      <>
        <div className="hero__figures">
          <div className="hero__figure hero__enter" style={staggerStyle(0)}>
            <p className="hero__label">{totalValue.title}</p>
            <p className="hero__amount">
              <Money amount={totalValue.amount} currency={currency} quietCents settled={settled} />
            </p>
            <p className="hero__meta" title={totalValue.beforeInflation === null ? undefined : t('hero.adjustedFor', { country: dataLabel(t, 'country', country) })}>
              {totalValue.beforeInflation === null
                ? t('hero.moneyPutIn', { amount: money(summary.moneyPutIn) })
                : t('hero.beforeInflation', { amount: money(totalValue.beforeInflation) })}
              {totalValue.beforeInflation === null && <HelpTip term={t('hero.moneyPutIn.term')} text={t('help.moneyPutIn')} />}
            </p>
            <dl className="hero__split">
              <div>
                <dt>{t('hero.invested')}</dt>
                <dd>{money(summary.holdingsValue)}</dd>
              </div>
              <div>
                <dt>{t('hero.cash')}</dt>
                <dd>{money(summary.cash)}</dd>
              </div>
            </dl>
          </div>

          <div className={`hero__figure hero__figure--profit hero__enter ${toneClass(gain.amount)}`} style={staggerStyle(1)}>
            <p className="hero__label">{gain.label}</p>
            <p className="hero__amount" style={pendingStyle}>
              <Money amount={gain.amount} currency={currency} signed quietCents settled={settled} />
            </p>
            <p className="hero__meta">
              {gain.percent !== null && (
                <>
                  <span className="hero__percent" style={pendingStyle}>
                    <RollingFigure figure={gainPercentFigure(gain.percent)} settled={settled} />
                  </span>{' '}
                </>
              )}
              {gain.phrase}
            </p>
            {payout ? <PayoutLine payout={payout} /> : <span />}
          </div>
        </div>

        {!summary.pricesAvailable && (
          <div className="hero__context hero__enter" style={staggerStyle(2)}>
            <p className="hero__note hero__note--warning">{t('hero.pricesUnavailable')}</p>
          </div>
        )}

        <GainBreakdown {...summary.ledger} currency={currency} story={story} />
      </>
    );
  };

  return (
    <section className="hero" aria-label={t('hero.section')} aria-busy={loading}>
      {body()}
    </section>
  );
};

export default HeroMetrics;
