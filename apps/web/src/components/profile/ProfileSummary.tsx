import type { SecondSalaryResponse, TimelineEntryDto } from '../../contracts';
import { intlLocale } from '../../i18n/locale';
import { useTranslation } from '../../i18n/useTranslation';
import { payoutWorthSaying } from '../../lib/goalsStrip';
import { formatMinor, formatPercent } from '../../lib/money';

interface ProfileSummaryProps {
  /** The home lived in today; without one, or without an income, there is nothing to sum up. */
  entry: TimelineEntryDto | undefined;
  secondSalary: SecondSalaryResponse | null;
  /** What the portfolio could pay comes first for this person, so the summary starts with it. */
  paysFirst?: boolean;
}

/** The answer before the detail: what is left each month, what share of the income that is, and what the portfolio could pay. */
export default function ProfileSummary({ entry, secondSalary, paysFirst = false }: ProfileSummaryProps) {
  const { t, locale } = useTranslation();
  if (!entry || entry.monthlyIncomeMinor <= 0) return null;
  const money = (amountMinor: number, currency: string) => formatMinor(amountMinor, currency, intlLocale(locale));
  const left = entry.savingsCapacityMinor;
  const pays = payoutWorthSaying(secondSalary) ? secondSalary : null;
  const portfolio = pays && (
    <dl className="profile-summary__figures profile-summary__portfolio">
      <div>
        <dt>{t('profile.summary.pays')}</dt>
        <dd>{money(pays.secondSalaryMinor, pays.currency)}</dd>
      </div>
    </dl>
  );

  return (
    <div className="profile-summary">
      {paysFirst && portfolio}
      {/* The home figures are about one home; what the portfolio could pay is about none. */}
      <div className="profile-summary__home">
        <p className="profile-summary__when">{t('profile.summary.now', { city: entry.city || entry.name })}</p>
        <dl className="profile-summary__figures" aria-label={t('profile.summary')}>
          <div>
            <dt>{t(left < 0 ? 'profile.summary.short' : 'profile.summary.left')}</dt>
            <dd className={left < 0 ? 'is-negative' : 'is-positive'}>{money(Math.abs(left), entry.currency)}</dd>
          </div>
          {left >= 0 && entry.savingsRate !== null && (
            <div>
              <dt>{t('profile.summary.kept')}</dt>
              <dd>{formatPercent(entry.savingsRate)}</dd>
            </div>
          )}
        </dl>
      </div>
      {!paysFirst && portfolio}
    </div>
  );
}
