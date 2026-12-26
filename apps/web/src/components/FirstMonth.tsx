import { useLandingFocus } from '../hooks/useLandingFocus';
import { useLivingPhases } from '../hooks/useLivingPhases';
import { useProfile } from '../hooks/useProfile';
import { useTranslation } from '../i18n/useTranslation';
import OnboardingWizard from './profile/OnboardingWizard';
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
  /** Which question is up, for the progress the dialog shows. */
  onStepChange: (step: number) => void;
  /** The home lived in today was saved. */
  onSaved: () => void;
  onSkip: () => void;
}

/** The second step of the first run: the three questions about their month, in the same dialog, fitted to what was saved. */
export default function FirstMonth({ recorded, currency, accountName, onStepChange, onSaved, onSkip }: FirstMonthProps) {
  const { t } = useTranslation();
  const profile = useProfile();
  const homes = useLivingPhases();
  const lead =
    recorded?.type === 'BOUGHT' && recorded.name
      ? t('firstSteps.month.leadInvestment', { name: recorded.name })
      : recorded?.type === 'DEPOSIT'
        ? t('firstSteps.month.leadCash')
        : t('firstSteps.month.lead');
  const unreadable = [profile.status, homes.status].some((status) => status !== 'ready' && status !== 'loading');

  if (unreadable) {
    return (
      <Message text={t('profile.errorFallback')}>
        <button
          type="button"
          className="btn-secondary-cancel"
          onClick={() => {
            profile.reload();
            homes.reload();
          }}
        >
          {t('common.tryAgain')}
        </button>
        <button type="button" className="first-steps__quiet" onClick={onSkip}>
          {t('firstSteps.skip')}
        </button>
      </Message>
    );
  }
  if (!profile.profile || !homes.asOf) return <Message text={t('common.loading')} />;

  return (
    <OnboardingWizard
      inline={{ lead, closeLabel: t('firstSteps.skip'), onStepChange }}
      profile={profile.profile}
      accountName={accountName}
      defaultCurrency={currency}
      today={homes.asOf}
      onSaveProfile={profile.save}
      onCreatePhase={(payload) => homes.createPhase(payload.create)}
      onFinished={onSaved}
      onClose={onSkip}
    />
  );
}

/** What stands in for the questions while they cannot be asked; focus stays in the dialog meanwhile. */
function Message({ text, children }: { text: string; children?: React.ReactNode }) {
  const line = useLandingFocus<HTMLParagraphElement>();
  return (
    <div className="first-steps__choose">
      <p ref={line} tabIndex={-1} className="first-steps__note" role="status">
        {text}
      </p>
      {children && <div className="first-steps__actions">{children}</div>}
    </div>
  );
}
