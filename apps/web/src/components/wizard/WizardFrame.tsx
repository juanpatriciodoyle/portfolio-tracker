import { AnimatePresence, useIsPresent } from 'motion/react';
import * as m from 'motion/react-m';
import { useEffect, useId, useRef, useState, type ComponentProps, type KeyboardEvent, type ReactNode } from 'react';
import { useTranslation } from '../../i18n/useTranslation';
import { LEAVE } from '../../lib/motionTokens';
import MilestoneBar, { type WizardStepInfo } from './MilestoneBar';

/** A field ready to type in. A control hidden behind its own button, such as a file input, is not one. */
const FIELD = 'input:not([disabled]):not([tabindex="-1"]), select:not([disabled]), textarea:not([disabled])';

/** The step on its way out leaves by the other side from where the new one comes in. */
const LEAVING = { gone: (back: boolean) => ({ opacity: 0, x: back ? 10 : -10, transition: LEAVE }) };

/** One step's content. Once it is on its way out it takes no clicks, keys or focus. */
function Step(props: ComponentProps<typeof m.div>) {
  const present = useIsPresent();
  return <m.div {...props} inert={!present} aria-hidden={present ? undefined : true} variants={LEAVING} exit="gone" />;
}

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

  // Each step opens with its first field ready to type in; one with nothing to type in, with its first button.
  useEffect(() => {
    const step = fields.current;
    (step?.querySelector<HTMLElement>(FIELD) ?? step?.querySelector<HTMLElement>('button:not([disabled])'))?.focus();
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
        {/* `popLayout`: the leaving step is lifted out of the flow, so the new one is in its place from the first frame. */}
        <AnimatePresence mode="popLayout" initial={false} custom={move.back}>
          <Step
            key={steps[stepIndex].id}
            className="wizard__step"
            data-direction={move.back ? 'back' : 'forward'}
            role="group"
            aria-labelledby={`${id}-${steps[stepIndex].id}-heading`}
            aria-describedby={lead ? `${id}-${steps[stepIndex].id}-lead` : undefined}
          >
            {lead && (
              <p className="wizard__lead" id={`${id}-${steps[stepIndex].id}-lead`}>
                {lead}
              </p>
            )}
            <h2 className="wizard__heading" id={`${id}-${steps[stepIndex].id}-heading`}>
              {heading}
            </h2>
            {hint && <p className="wizard__hint">{hint}</p>}
            {resumed && <p className="wizard__resumed">{t('wizard.resumed')}</p>}
            <div className="wizard__fields" ref={fields}>
              {children}
            </div>
          </Step>
        </AnimatePresence>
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
