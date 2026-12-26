import { ArrowLeft, ArrowUpRight, PlusCircle } from 'lucide-react';
import { useState } from 'react';
import { useLandingFocus } from '../hooks/useLandingFocus';
import { useTranslation } from '../i18n/useTranslation';
import TransactionForm, { type RecordedTransaction } from './TransactionForm';

type Kind = 'BOUGHT' | 'DEPOSIT';

interface FirstTransactionProps {
  currency: string;
  /** What the home lived in today costs each month, already written; null when that is not known. */
  monthlyCosts: string | null;
  /** A transaction was saved: the figures need reading again. */
  onRecorded: (recorded?: RecordedTransaction) => void;
  /** The new figures are slow to arrive and the person asks again. */
  onRetry: () => void;
}

/** The first step of the first run, which cannot be put off: what do you have today, then the short form for it. */
export default function FirstTransaction({ currency, monthlyCosts, onRecorded, onRetry }: FirstTransactionProps) {
  const { t } = useTranslation();
  const [kind, setKind] = useState<Kind | null>(null);
  const [saved, setSaved] = useState(false);

  if (saved) return <Saved onRetry={onRetry} />;
  if (kind === null) return <Choices monthlyCosts={monthlyCosts} onChoose={setKind} />;

  return (
    <>
      <button type="button" className="first-steps__quiet first-steps__back" onClick={() => setKind(null)}>
        <ArrowLeft size={14} aria-hidden="true" /> {t('common.back')}
      </button>
      <h2 className="first-steps__question">{t('firstSteps.have.question')}</h2>
      <TransactionForm
        key={kind}
        first={kind}
        currency={currency}
        onSuccess={(recorded) => {
          setSaved(true);
          onRecorded(recorded);
        }}
      />
    </>
  );
}

function Choices({ monthlyCosts, onChoose }: { monthlyCosts: string | null; onChoose: (kind: Kind) => void }) {
  const { t } = useTranslation();
  const question = useLandingFocus<HTMLHeadingElement>();
  return (
    <div className="first-steps__choose">
      <h2 ref={question} tabIndex={-1} className="first-steps__question">
        {t('firstSteps.have.question')}
      </h2>
      <p className="first-steps__note">{t('firstSteps.have.note')}</p>
      {monthlyCosts && <p className="first-steps__note">{t('firstSteps.have.costs', { amount: monthlyCosts })}</p>}
      <div className="first-steps__choices">
        <button type="button" className="first-steps__choice" onClick={() => onChoose('BOUGHT')}>
          <ArrowUpRight size={18} aria-hidden="true" /> {t('firstSteps.investment')}
        </button>
        <button type="button" className="first-steps__choice" onClick={() => onChoose('DEPOSIT')}>
          <PlusCircle size={18} aria-hidden="true" /> {t('firstSteps.cash')}
        </button>
      </div>
    </div>
  );
}

/** Saved, and waiting for the new figures. The way to ask again shows only when they are slow. */
function Saved({ onRetry }: { onRetry: () => void }) {
  const { t } = useTranslation();
  const note = useLandingFocus<HTMLParagraphElement>();
  return (
    <div className="first-steps__choose">
      <p ref={note} tabIndex={-1} className="first-steps__question" role="status">
        {t('firstSteps.saved')}
      </p>
      <button type="button" className="first-steps__quiet first-steps__late" onClick={onRetry}>
        {t('common.tryAgain')}
      </button>
    </div>
  );
}
