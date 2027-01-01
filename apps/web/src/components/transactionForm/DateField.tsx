import type { MouseEvent } from 'react';
import { Calendar } from 'lucide-react';
import { useTranslation } from '../../i18n/useTranslation';
import { localDay } from '../../lib/localDay';

/** A click on "Today" means another day: the calendar opens, as it does from the field's own icon. */
function openCalendar(event: MouseEvent<HTMLInputElement>) {
  try {
    event.currentTarget.showPicker?.();
  } catch {
    // A browser that refuses still edits the field in place.
  }
}

export default function DateField({ fieldId, value, onChange, error }: { fieldId: string; value: string; onChange: (date: string) => void; error?: string }) {
  const { t } = useTranslation();
  /** Today's date reads as the word, over a field that still opens the calendar and takes typing. */
  const isToday = value === localDay(new Date());
  return (
    <div>
      <label htmlFor={`${fieldId}-date`} className="tx-label tx-label--icon">
        <Calendar size={14} aria-hidden="true" /> {t('tx.date')}
      </label>
      <span className="date-field">
        <input
          id={`${fieldId}-date`}
          type="date"
          className={isToday ? 'tx-input date-field__input is-today' : 'tx-input date-field__input'}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onClick={isToday ? openCalendar : undefined}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${fieldId}-date-error` : isToday ? `${fieldId}-today` : undefined}
          required
        />
        {isToday && (
          <span className="date-field__today" id={`${fieldId}-today`}>
            {t('tx.today')}
          </span>
        )}
      </span>
      {error && (
        <p role="alert" className="tx-sale-error" id={`${fieldId}-date-error`}>
          {error}
        </p>
      )}
    </div>
  );
}
