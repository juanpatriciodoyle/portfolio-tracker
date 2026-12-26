import { AnimatePresence } from 'motion/react';
import * as m from 'motion/react-m';
import { useId, useState } from 'react';
import LanguageSelector from '../i18n/LanguageSelector';
import { useTranslation } from '../i18n/useTranslation';
import type { FirstStepsView } from '../lib/emptyAccount';
import { LEAVE } from '../lib/motionTokens';
import FirstMonth from './FirstMonth';
import FirstTransaction from './FirstTransaction';
import Modal from './Modal';
import { ONBOARDING_STEPS } from './profile/onboardingFlow';
import ProfileAvatar from './ProfileAvatar';
import SignOutButton from './SignOutButton';
import type { RecordedTransaction } from './TransactionForm';
import MilestoneBar from './wizard/MilestoneBar';

interface FirstStepsProps {
  /** What to ask and what was put off; null while that is not known yet. */
  view: FirstStepsView | null;
  currency: string;
  /** What the home lived in today costs each month, already written; null when that is not known. */
  monthlyCosts: string | null;
  accountName: string;
  /** The administrator reaches Analytics from the dialog, whatever their own account holds. */
  isAdmin: boolean;
  /** A transaction was saved, or its figures are asked for again. */
  onFiguresChanged: () => void;
  onHomeSaved: () => void;
  onSkipMonth: () => void;
  onRestoreMonth: () => void;
  onOpenProfile: () => void;
  onSignOut: () => void;
}

const LEAVING = { opacity: 0, transition: LEAVE };

/**
 * The first run of a new account, in one dialog over a blurred Home: what the person has, then the three questions about
 * their month, each step fitted to the answers before it. The first cannot be put off; the questions can, and then keep
 * one quiet line on Home. Nothing here counts towards any figure.
 */
export default function FirstSteps({
  view,
  currency,
  monthlyCosts,
  accountName,
  isAdmin,
  onFiguresChanged,
  onHomeSaved,
  onSkipMonth,
  onRestoreMonth,
  onOpenProfile,
  onSignOut,
}: FirstStepsProps) {
  const { t } = useTranslation();
  const skippedId = useId();
  const [recorded, setRecorded] = useState<RecordedTransaction | null>(null);
  const [question, setQuestion] = useState(0);

  const questions = ONBOARDING_STEPS.map((id) => ({ id, label: t(`onboarding.${id}.label`) }));
  const have = { id: 'have', label: t('firstSteps.milestone.have') };
  // The progress reads in the order things were done: a home saved before anything is held comes first.
  const homeFirst = view?.ask === 'have' && view.done.month;
  const milestones = homeFirst ? [...questions, have] : [have, ...questions];
  const current = view?.ask === 'month' ? 1 + question : homeFirst ? questions.length : 0;

  return (
    <>
      <AnimatePresence>
        {view?.ask && (
          <Modal key="first-steps" label={t('firstSteps.section')} calm steady onClose={view.ask === 'month' ? onSkipMonth : undefined}>
            <div className="first-run">
              <div className="first-run__header">
                <p className="wizard__title">{t('firstSteps.section')}</p>
                {/* The ways out stay in reach (the profile is where the account is deleted): the first step cannot be put off, so this must never be a trap. */}
                <div className="first-run__account">
                  <LanguageSelector />
                  <ProfileAvatar onOpen={onOpenProfile} />
                  <SignOutButton onSignOut={onSignOut} />
                </div>
              </div>
              <MilestoneBar steps={milestones} current={current} />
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
                    />
                  ) : (
                    <FirstMonth recorded={recorded} currency={currency} accountName={accountName} onStepChange={setQuestion} onSaved={onHomeSaved} onSkip={onSkipMonth} />
                  )}
                </m.div>
              </AnimatePresence>
              {isAdmin && (
                <button type="button" className="first-steps__quiet first-run__admin" onClick={onOpenProfile}>
                  {t('profile.tab.analytics')}
                </button>
              )}
            </div>
          </Modal>
        )}
      </AnimatePresence>

      {view?.skipped && (
        <p className="first-steps__skipped">
          <span id={skippedId}>{t('firstSteps.skipped.month')}</span>
          <button type="button" className="goals-strip__link" aria-describedby={skippedId} onClick={onRestoreMonth}>
            {t('firstSteps.add')}
          </button>
        </p>
      )}
    </>
  );
}
