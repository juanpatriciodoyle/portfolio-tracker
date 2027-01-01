import { intlLocale } from '../../i18n/locale';
import { useTranslation } from '../../i18n/useTranslation';
import { currencyExponent, formatMinor } from '../../lib/money';

interface PayWithCashProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  /** The cash held in `currency`. */
  cashAvailable: number;
  currency: string;
}

export default function PayWithCash({ checked, onChange, cashAvailable, currency }: PayWithCashProps) {
  const { t, locale } = useTranslation();
  return (
    <label className="tx-check">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span>
        <span className="tx-check__title">{t('tx.payWithCash')}</span>
        <span className="tx-check__note">{t('tx.payWithCashHint')}</span>
        {cashAvailable > 0.005 && (
          <span className="tx-check__note">
            {t('tx.cashAvailable', { amount: formatMinor(Math.round(cashAvailable * 10 ** currencyExponent(currency)), currency, intlLocale(locale)) })}
          </span>
        )}
      </span>
    </label>
  );
}
