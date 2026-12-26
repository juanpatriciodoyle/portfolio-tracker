import { ArrowUpRight, PlusCircle } from 'lucide-react';
import { useState } from 'react';
import { useLandingFocus } from '../hooks/useLandingFocus';
import { useTranslation } from '../i18n/useTranslation';
import TransactionForm, { type RecordedTransaction } from './TransactionForm';

interface FirstTransactionProps {
  currency: string;
  /** What the home lived in today costs each month, already written; null when that is not known. */
  monthlyCosts: string | null;
  /** A transaction was saved: the figures need reading again. */
  onRecorded: (recorded?: RecordedTransaction) => void;
  /** The new figures are slow to arrive and the person asks again. */
  onRetry: () => void;
  onSkip: () => void;
}

/** The first step of a new account, on its card: what do you have today, then the short form for it. */
export default function FirstTransaction({ currency, monthlyCosts, onRecorded, onRetry, onSkip }: FirstTransactionProps) {
  const { t } = useTranslation();
  const question = useLandingFocus<HTMLHeadingElement>();
  const [kind, setKind] = useState<'BOUGHT' | 'DEPOSIT' | null>(null);
  const [saved, setSaved] = useState(false);

  if (saved) return <Saved onRetry={onRetry} />;

  const back = () => {
    setKind(null);
    question.current?.focus();
  };

  return (
    <>
      <h2 ref={question} tabIndex={-1} className="first-steps__question">
        {t('firstSteps.have.question')}
      </h2>
      {kind === null ? (
        <>
          <p className="first-steps__note">{t('firstSteps.have.note')}</p>
          {monthlyCosts && <p className="first-steps__note">{t('firstSteps.have.costs', { amount: monthlyCosts })}</p>}
          <div className="first-steps__choices">
            <button type="button" className="first-steps__choice" onClick={() => setKind('BOUGHT')}>
              <ArrowUpRight size={18} aria-hidden="true" /> {t('firstSteps.investment')}
            </button>
            <button type="button" className="first-steps__choice" onClick={() => setKind('DEPOSIT')}>
              <PlusCircle size={18} aria-hidden="true" /> {t('firstSteps.cash')}
            </button>
          </div>
          <button type="button" className="first-steps__quiet" onClick={onSkip}>
            {t('firstSteps.skip')}
          </button>
        </>
      ) : (
        <>
          <TransactionForm
            key={kind}
            first={kind}
            currency={currency}
            onSuccess={(recorded) => {
              setSaved(true);
              onRecorded(recorded);
            }}
          />
          <button type="button" className="first-steps__quiet" onClick={back}>
            {t('common.back')}
          </button>
        </>
      )}
    </>
  );
}

/** Saved, and waiting for the new figures. The way to ask again shows only when they are slow. */
function Saved({ onRetry }: { onRetry: () => void }) {
  const { t } = useTranslation();
  const note = useLandingFocus<HTMLParagraphElement>();
  return (
    <>
      <p ref={note} tabIndex={-1} className="first-steps__question" role="status">
        {t('firstSteps.saved')}
      </p>
      <button type="button" className="first-steps__quiet first-steps__late" onClick={onRetry}>
        {t('common.tryAgain')}
      </button>
    </>
  );
}
