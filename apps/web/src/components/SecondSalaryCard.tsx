import { intlLocale } from '../i18n/locale';
import { useTranslation } from '../i18n/useTranslation';
import { useId, useState, type FormEvent } from 'react';
import type { SecondSalaryResponse } from '../contracts';
import type { MutationResult } from '../lib/apiErrors';
import { keepDecimal } from '../lib/inputFilters';
import { minorToInputString } from '../lib/money';
import { barSlide } from '../lib/scale';
import { describeSecondSalary } from './describeSecondSalary';
import { describeFailure } from './profile/failureMessage';
import { validateTargetForm } from './secondSalaryTargetForm';
import { useSubmitOnce } from '../hooks/useSubmitOnce';

interface SecondSalaryCardProps {
  secondSalary: SecondSalaryResponse;
  /** The city lived in today: whose costs the figure is set against. */
  home?: string;
  /** The card's title, when "Second Salary" is not the word for this person (someone retired has none to replace). */
  title?: string;
  /** Sets the monthly amount to aim at; null clears it. */
  onSaveTarget: (monthlyMinor: number | null) => Promise<MutationResult>;
}

/** What the portfolio pays each month, and how close that is to the amount the person chose to aim at. */
export default function SecondSalaryCard({ secondSalary, home, title, onSaveTarget }: SecondSalaryCardProps) {
  const words = useTranslation();
  const { t, locale } = words;
  const id = useId();
  const view = describeSecondSalary(secondSalary, intlLocale(locale), t, home);
  const [editing, setEditing] = useState(false);
  const [typed, setTyped] = useState('');
  const [error, setError] = useState<string | null>(null);
  const { run, pending: busy } = useSubmitOnce();

  const open = () => {
    setTyped(secondSalary.target ? minorToInputString(secondSalary.target.monthlyMinor, secondSalary.currency) : '');
    setError(null);
    setEditing(true);
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const result = validateTargetForm(typed, secondSalary.currency, t);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    await run(async () => {
      const saved = await onSaveTarget(result.monthlyMinor);
      if (saved.ok) setEditing(false);
      else setError(describeFailure(saved.failure, [], words));
    });
  };

  const form = (
    <form className="second-salary-card__form" onSubmit={submit} noValidate aria-label={t('secondSalary.form')}>
      <div className="form-group">
        <label className="form-label" htmlFor={`${id}-target`}>
          {t('secondSalary.monthlyTarget', { currency: secondSalary.currency })}
        </label>
        <input
          id={`${id}-target`}
          className="form-input"
          inputMode="decimal"
          autoComplete="off"
          autoFocus
          placeholder={t('secondSalary.placeholder')}
          value={typed}
          onChange={(event) => setTyped(keepDecimal(event.target.value))}
          aria-invalid={error !== null || undefined}
          aria-describedby={error ? `${id}-error` : undefined}
        />
        {error && (
          <p className="form-error-text" id={`${id}-error`} role="alert">
            {error}
          </p>
        )}
      </div>
      <div className="second-salary-card__actions">
        <button type="button" className="btn-secondary-cancel" onClick={() => setEditing(false)}>
          {t('common.cancel')}
        </button>
        <button type="submit" className="btn-primary-apply" disabled={busy} aria-busy={busy}>
          {busy ? t('wizard.saving') : t('secondSalary.saveTarget')}
        </button>
      </div>
    </form>
  );

  return (
    <section className="second-salary-card" aria-labelledby={`${id}-title`}>
      <div className="second-salary-card__top">
        <h2 className="second-salary-card__title" id={`${id}-title`}>
          {title ?? t('secondSalary.title')}
        </h2>
        {view.target && !editing && (
          <button type="button" className="profile-text-button" onClick={open}>
            {t('secondSalary.editTarget')}
          </button>
        )}
      </div>
      <p className="second-salary-card__explanation">{view.explanation}</p>

      {view.target === null && !editing && (
        <div className="second-salary-card__empty">
          <p className="second-salary-card__income">{t('secondSalary.pays', { income: view.income })}</p>
          <button type="button" className="btn-primary-apply" onClick={open}>
            {t('secondSalary.setTarget')}
          </button>
        </div>
      )}

      {editing && form}

      {view.target && !editing && (
        <>
          <p className="second-salary-card__income">
            <strong>{view.income}</strong> <span className="second-salary-card__of">{t('secondSalary.of', { label: view.target.label })}</span>
          </p>
          <div
            className="second-salary-card__track"
            role="progressbar"
            aria-label={view.target.summary}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.floor(view.target.fill * 100)}
          >
            <div className={`second-salary-card__fill${view.target.reached ? ' is-reached' : ''}`} style={{ transform: barSlide(view.target.fill * 100) }} />
          </div>
          <p className="second-salary-card__note">{view.target.note}</p>
        </>
      )}

      {view.covers && <p className="second-salary-card__covers">{view.covers}</p>}
      <p className="second-salary-card__assumption">{view.assumption}</p>
    </section>
  );
}
