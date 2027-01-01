import { useTranslation } from '../../i18n/useTranslation';
import type { EditableTransaction } from '../../lib/transactionRows';

const TYPE_LABELS = { BOUGHT: 'tx.type.bought', SOLD: 'tx.type.sold', DEPOSIT: 'tx.type.deposit', WITHDRAWAL: 'tx.type.withdraw' } as const;

/** What a correction cannot change: the kind, and what was traded. */
export default function LockedTransaction({ editing, type }: { editing: EditableTransaction; type: keyof typeof TYPE_LABELS }) {
  const { t } = useTranslation();
  const isCashOp = type === 'DEPOSIT' || type === 'WITHDRAWAL';
  return (
    <>
      <p className="tx-locked-line">
        <span className={`tx-locked-line__kind${type === 'SOLD' ? ' tx-locked-line__kind--sold' : isCashOp ? ' tx-locked-line__kind--cash' : ''}`}>{t(TYPE_LABELS[type])}</span>
        {!isCashOp && (
          <>
            <span className="tx-locked-line__name">{editing.name || editing.symbol}</span>
            <span className="tx-locked-line__symbol">{editing.symbol}</span>
          </>
        )}
      </p>
      <p className="tx-locked-hint">{t('tx.lockedHint')}</p>
    </>
  );
}
