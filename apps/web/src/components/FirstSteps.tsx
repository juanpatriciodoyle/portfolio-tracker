import { AnimatePresence } from 'motion/react';
import * as m from 'motion/react-m';
import { useId, useState, type ReactNode } from 'react';
import { useTranslation } from '../i18n/useTranslation';
import { FIRST_STEPS, type FirstStep, type FirstStepsView } from '../lib/emptyAccount';
import { LEAVE } from '../lib/motionTokens';
import FirstMonth from './FirstMonth';
import FirstTransaction from './FirstTransaction';
import type { RecordedTransaction } from './TransactionForm';

interface FirstStepsProps {
  /** What to ask and what was put off; null while that is not known yet. */
  view: FirstStepsView | null;
  currency: string;
  /** What the home lived in today costs each month, already written; null when that is not known. */
  monthlyCosts: string | null;
  accountName: string;
  /** A transaction was saved, or its figures are asked for again. */
  onFiguresChanged: () => void;
  onHomeSaved: () => void;
  onSkip: (step: FirstStep) => void;
  onRestore: (step: FirstStep) => void;
  onOpenProfile: () => void;
  /** What takes the card's place once the answers are in. */
  children?: ReactNode;
}

const LEAVING = { opacity: 0, transition: LEAVE };

/**
 * The first steps of a new account: one card at a time, on Home, and one quiet line for each step put off. Nothing opens
 * by itself, and nothing here counts towards any figure.
 */
export default function FirstSteps({ view, currency, monthlyCosts, accountName, onFiguresChanged, onHomeSaved, onSkip, onRestore, onOpenProfile, children }: FirstStepsProps) {
  const { t } = useTranslation();
  const id = useId();
  const [recorded, setRecorded] = useState<RecordedTransaction | null>(null);
  // The marks count the cards already passed, done or put off, so they fill from the left whichever came first.
  const passed = view ? FIRST_STEPS.filter((step) => view.done[step] || view.skipped.includes(step)).length : 0;

  return (
    <>
      <AnimatePresence initial={false}>
        {view?.ask && (
          <m.section key="card" className="first-steps surface-lit hero__enter" aria-label={t('firstSteps.section')} exit={LEAVING}>
            <div className="first-steps__marks" role="img" aria-label={t('firstSteps.progress', { step: passed + 1, total: FIRST_STEPS.length })}>
              {FIRST_STEPS.map((step, position) => (
                <span key={step} className="first-steps__mark" data-done={position < passed || undefined} />
              ))}
            </div>
            <AnimatePresence mode="wait" initial={false}>
              <m.div key={view.ask} className="first-steps__body" exit={LEAVING}>
                {view.ask === 'have' ? (
                  <FirstTransaction
                    currency={currency}
                    monthlyCosts={monthlyCosts}
                    onRecorded={(transaction) => {
                      setRecorded(transaction ?? null);
                      onFiguresChanged();
                    }}
                    onRetry={onFiguresChanged}
                    onSkip={() => onSkip('have')}
                  />
                ) : (
                  <FirstMonth recorded={recorded} currency={currency} accountName={accountName} onSaved={onHomeSaved} onSkip={() => onSkip('month')} onOpenProfile={onOpenProfile} />
                )}
              </m.div>
            </AnimatePresence>
          </m.section>
        )}
      </AnimatePresence>

      {children}

      {view?.skipped.map((step) => (
        <p key={step} className="first-steps__skipped">
          <span id={`${id}-${step}`}>{t(`firstSteps.skipped.${step}`)}</span>
          <button type="button" className="goals-strip__link" aria-describedby={`${id}-${step}`} onClick={() => onRestore(step)}>
            {t('firstSteps.add')}
          </button>
        </p>
      ))}
    </>
  );
}
