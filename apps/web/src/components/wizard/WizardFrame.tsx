import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { useTranslation } from '../../i18n/useTranslation';
import MilestoneBar, { type WizardStepInfo } from './MilestoneBar';

export interface WizardFrameProps {
  /** Names the whole flow, e.g. "Add a living phase". */
  title: string;
  steps: readonly WizardStepInfo[];
  stepIndex: number;
  /** What this step asks, in a sentence. */
  heading: string;
  hint?: string;
  /** True on the step the person was brought back to from an earlier visit. */
  resumed?: boolean;
  error?: string | null;
  busy?: boolean;
  /** Hides the main button while the step holds a form with a main button of its own. */
  hideNext?: boolean;
  finishLabel: string;
  onBack: () => void;
  onNext: () => void;
  onClose: () => void;
  children: ReactNode;
  /** Left out inside a dialog that already shows its own title and progress. */
  header?: boolean;
  /** A line above the question, such as why it is being asked. */
  lead?: string;
  /** What the first step's way out says, when it is not a cancel. */
  closeLabel?: string;
}

/**
 * The inside of a guided flow: progress, heading, buttons and Enter to continue. The caller owns the answers and decides
 * when a step is complete. `WizardModal` puts this in a dialog of its own.
 */
export default function WizardFrame({
  title,
  steps,
  stepIndex,
  heading,
  hint,
  resumed = false,
  error,
  busy = false,
  hideNext = false,
  finishLabel,
  onBack,
  onNext,
  onClose,
  children,
  header = true,
  lead,
  closeLabel,
}: WizardFrameProps) {
  const { t } = useTranslation();
  const id = useId();
  const fields = useRef<HTMLDivElement>(null);
  const isFirst = stepIndex === 0;
  const isLast = stepIndex === steps.length - 1;
  // Which way the last move went, so the new step comes in from that side.
  const [move, setMove] = useState({ index: stepIndex, back: false });
  if (move.index !== stepIndex) setMove({ index: stepIndex, back: stepIndex < move.index });

  // Each step opens with its first field ready to type in.
  useEffect(() => {
    fields.current?.querySelector<HTMLElement>('input:not([disabled]), select:not([disabled]), textarea:not([disabled])')?.focus();
  }, [stepIndex]);

  // Enter in a text field moves on. Fields that use Enter themselves mark the event as handled,
  // and a form inside a step (such as adding a bill) submits itself.
  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== 'Enter' || event.defaultPrevented || busy) return;
    const target = event.target;
    if (!(target instanceof HTMLInputElement) || target.closest('form') || ['checkbox', 'radio'].includes(target.type)) return;
    event.preventDefault();
    onNext();
  };

  return (
    <div className="wizard">
      {header && (
        <header className="wizard__header">
          <p className="wizard__title">{title}</p>
          <MilestoneBar steps={steps} current={stepIndex} />
        </header>
      )}

      <div className="wizard__body" onKeyDown={handleKeyDown}>
        <div
          key={steps[stepIndex].id}
          className="wizard__step"
          data-direction={move.back ? 'back' : 'forward'}
          role="group"
          aria-labelledby={`${id}-heading`}
          aria-describedby={lead ? `${id}-lead` : undefined}
        >
          {lead && (
            <p className="wizard__lead" id={`${id}-lead`}>
              {lead}
            </p>
          )}
          <h2 className="wizard__heading" id={`${id}-heading`}>
            {heading}
          </h2>
          {hint && <p className="wizard__hint">{hint}</p>}
          {resumed && <p className="wizard__resumed">{t('wizard.resumed')}</p>}
          <div className="wizard__fields" ref={fields}>
            {children}
          </div>
        </div>
      </div>

      {error && (
        <p className="form-error-text wizard__error" role="alert">
          {error}
        </p>
      )}

      <footer className="wizard__footer">
        <button type="button" className="btn-secondary-cancel" onClick={isFirst ? onClose : onBack} disabled={busy}>
          {isFirst ? (closeLabel ?? t('common.cancel')) : t('common.back')}
        </button>
        {!hideNext && (
          <button type="button" className="btn-primary-apply wizard__next" onClick={onNext} disabled={busy}>
            {busy ? t('wizard.saving') : isLast ? finishLabel : t('common.continue')}
          </button>
        )}
      </footer>
    </div>
  );
}
