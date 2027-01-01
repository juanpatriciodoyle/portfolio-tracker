import { ArrowDownLeft, ArrowUpRight, MinusCircle, PlusCircle } from 'lucide-react';
import SlidingIndicator from '../SlidingIndicator';
import { useTranslation } from '../../i18n/useTranslation';
import type { RecordedTransaction } from '../TransactionForm';

/** The four kinds, each with its own colour (`.tx-type--*`). */
const TYPE_TABS = [
  { value: 'BOUGHT', label: 'tx.type.bought', tone: 'bought', Icon: ArrowUpRight },
  { value: 'SOLD', label: 'tx.type.sold', tone: 'sold', Icon: ArrowDownLeft },
  { value: 'DEPOSIT', label: 'tx.type.deposit', tone: 'deposit', Icon: PlusCircle },
  { value: 'WITHDRAWAL', label: 'tx.type.withdraw', tone: 'withdraw', Icon: MinusCircle },
] as const;

interface TypeTabsProps {
  fieldId: string;
  type: RecordedTransaction['type'];
  onChoose: (type: RecordedTransaction['type']) => void;
}

/** The kind of transaction being logged. */
export default function TypeTabs({ fieldId, type, onChoose }: TypeTabsProps) {
  const { t } = useTranslation();
  return (
    <div className="tx-types">
      {TYPE_TABS.map(({ value, label, tone, Icon }) => (
        <button key={value} type="button" className={`tx-type tx-type--${tone}`} aria-pressed={type === value} onClick={() => onChoose(value)}>
          {type === value && <SlidingIndicator id={`${fieldId}-kind`} choice={type} className="tx-type__mark" layout="position" radius={6} />}
          <Icon size={14} aria-hidden="true" /> {t(label)}
        </button>
      ))}
    </div>
  );
}
