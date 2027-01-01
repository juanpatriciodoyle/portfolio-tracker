import React from 'react';
import { useGlide } from '../hooks/useGlide';
import { useTranslation } from '../i18n/useTranslation';
import { dataLabel } from '../i18n/dataLabels';
import { currencyName } from '../lib/currencies';
import type { CashBalanceLine, IdleCashNote } from '../contracts';
import { formatCurrency, currencyExponent, displayLocale, formatMoneyFixed, formatUpTo } from '../lib/money';
import Unfold from './Unfold';

interface CashBalancesTableProps {
  cashBalances?: CashBalanceLine[];
  /** The cash figure of the home screen: the hero's own, never added up again here. */
  cashBalance?: number;
  reportingCurrency?: string;
  /** What is worth saying about cash left idle, as the server found it; null when nothing is. */
  idleCash?: IdleCashNote | null;
  country?: string;
}

export const CashBalancesTable: React.FC<CashBalancesTableProps> = ({
  cashBalances,
  cashBalance = 0,
  reportingCurrency = 'EUR',
  idleCash: note = null,
  country = '',
}) => {
  const { t } = useTranslation();
  const [showCurrencies, setShowCurrencies] = React.useState(false);
  const { glide } = useGlide();
  // If cashBalances is provided and has items, use them; otherwise fallback to single cashBalance
  const items: CashBalanceLine[] = React.useMemo(() => {
    if (cashBalances && cashBalances.length > 0) {
      return cashBalances;
    }
    if (cashBalance > 0) {
      return [
        {
          currency: reportingCurrency,
          balance: cashBalance,
          balanceInReportingCurrency: cashBalance,
          percentage: 100,
        },
      ];
    }
    return [];
  }, [cashBalances, cashBalance, reportingCurrency]);

  const pills = (
    <ul className="cash-row__list">
      {items.map((item) => (
        <li key={item.currency} className="cash-pill" title={currencyName(item.currency, displayLocale())}>
          <span className="cash-pill__currency">{item.currency}</span>
          {/* In its own currency, with that currency's own decimals (none for yen). */}
          <span className="cash-pill__amount">{formatMoneyFixed(item.balance, item.currency.toUpperCase(), currencyExponent(item.currency))}</span>
          {item.currency.toUpperCase() !== reportingCurrency.toUpperCase() && (
            <span className="cash-pill__converted">
              ≈ {formatCurrency(item.balanceInReportingCurrency, reportingCurrency)}
            </span>
          )}
        </li>
      ))}
    </ul>
  );

  return (
    <section className="cash-row home-section" id="cash-balances" data-dashboard-section="" aria-label={t('cash.title')}>
      <h2 className="dashboard-panel-title">{t('cash.title')}</h2>
      {items.length === 0 ? (
        <span className="cash-row__empty">{t('cash.empty')}</span>
      ) : note ? (
        <div className="cash-note">
          <p className="cash-note__text">
            {t(note.hasForeignCash ? 'cash.idleWithCurrency' : 'cash.idle', {
              amount: formatCurrency(note.cash, reportingCurrency, 0),
              percent: note.sharePercent,
              rate: formatUpTo(note.inflationRatePercent, 1),
              country: dataLabel(t, 'country', country),
              loss: formatCurrency(note.annualLoss, reportingCurrency, 0),
            })}
          </p>
          <button
            type="button"
            className="cash-note__toggle"
            aria-expanded={showCurrencies}
            onClick={() => {
              glide();
              setShowCurrencies(!showCurrencies);
            }}
          >
            {showCurrencies ? t('cash.hideCurrencies') : t('cash.byCurrency')}
          </button>
          <Unfold open={showCurrencies}>{pills}</Unfold>
        </div>
      ) : (
        pills
      )}
    </section>
  );
};

export default CashBalancesTable;
