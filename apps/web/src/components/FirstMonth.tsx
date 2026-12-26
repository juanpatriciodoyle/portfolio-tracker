import { AnimatePresence } from 'motion/react';
import { useRef, useState } from 'react';
import { useLandingFocus } from '../hooks/useLandingFocus';
import { useLivingPhases } from '../hooks/useLivingPhases';
import { useProfile } from '../hooks/useProfile';
import { useResumableFlow } from '../hooks/useStepDraft';
import { useTranslation } from '../i18n/useTranslation';
import OnboardingWizard from './profile/OnboardingWizard';
import { ONBOARDING_KEY, onboardingDraftSchema } from './profile/onboardingFlow';
import type { RecordedTransaction } from './TransactionForm';
// The questions are the profile page's own, and so are their styles.
import './profile/profile.css';

interface FirstMonthProps {
  /** What was just saved on the first step, to name it; null when nothing was saved here. */
  recorded: RecordedTransaction | null;
  /** The currency the questions start with. */
  currency: string;
  /** What the account already greets the person with: it becomes their name, so nobody is asked for it. */
  accountName: string;
  /** The home lived in today was saved. */
  onSaved: () => void;
  onSkip: () => void;
  onOpenProfile: () => void;
}

/** The second step of a new account: the three questions about their month, asked right here on Home. */
export default function FirstMonth({ recorded, currency, accountName, onSaved, onSkip, onOpenProfile }: FirstMonthProps) {
  const { t } = useTranslation();
  const question = useLandingFocus<HTMLHeadingElement>();
  const profile = useProfile();
  const homes = useLivingPhases();
  // A refresh while the questions were open brings them back, as on the profile page.
  const flow = useResumableFlow(ONBOARDING_KEY, onboardingDraftSchema);
  const [open, setOpen] = useState(flow.resumable);
  const saved = useRef(false);
  const unreadable = [profile.status, homes.status].some((status) => status !== 'ready' && status !== 'loading');

  const start = () => {
    // The profile page says what is wrong and offers to try again.
    if (unreadable) return onOpenProfile();
    if (saved.current) return;
    flow.opened();
    setOpen(true);
  };
  const close = () => {
    flow.closed();
    setOpen(false);
  };

  const heading =
    recorded?.type === 'BOUGHT' && recorded.name
      ? t('firstSteps.month.afterInvestment', { name: recorded.name })
      : recorded?.type === 'DEPOSIT'
        ? t('firstSteps.month.afterCash')
        : t('firstSteps.month.question');

  return (
    <>
      <h2 ref={question} tabIndex={-1} className="first-steps__question">
        {heading}
      </h2>
      <p className="first-steps__note">{t('firstSteps.month.note')}</p>
      <div className="first-steps__actions">
        <button type="button" className="header-primary" onClick={start}>
          {t('profile.tellUs')}
        </button>
        <button type="button" className="first-steps__quiet" onClick={onSkip}>
          {t('firstSteps.skip')}
        </button>
      </div>

      {/* The home is reported once the dialog has left, so the card never goes from under it. */}
      <AnimatePresence
        onExitComplete={() => {
          if (saved.current) onSaved();
        }}
      >
        {open && profile.profile && homes.asOf && (
          <OnboardingWizard
            key="onboarding"
            profile={profile.profile}
            accountName={accountName}
            defaultCurrency={currency}
            today={homes.asOf}
            onSaveProfile={profile.save}
            onCreatePhase={(payload) => homes.createPhase(payload.create)}
            onFinished={() => {
              saved.current = true;
              close();
            }}
            onClose={close}
          />
        )}
      </AnimatePresence>
    </>
  );
}
