import { ArrowDownLeft, ArrowUpRight, MinusCircle, PlusCircle } from 'lucide-react';
import { useTranslation } from '../../i18n/useTranslation';
import type { TransactionLog } from '../TransactionHistoryTable';

const BADGES = {
  BOUGHT: { label: 'tx.type.bought', tone: 'bought', Icon: ArrowUpRight },
  SOLD: { label: 'tx.type.sold', tone: 'sold', Icon: ArrowDownLeft },
  DEPOSIT: { label: 'tx.type.deposit', tone: 'deposit', Icon: PlusCircle },
  WITHDRAWAL: { label: 'tx.type.withdraw', tone: 'withdraw', Icon: MinusCircle },
} as const;

export default function TypeBadge({ type }: { type: TransactionLog['type'] }) {
  const { t } = useTranslation();
  // A kind the server might add is shown as it is named.
  if (!(type in BADGES)) return <span>{type}</span>;
  const { label, tone, Icon } = BADGES[type];
  return (
    <span className={`tx-badge tx-badge--${tone}`}>
      <Icon size={14} /> {t(label)}
    </span>
  );
}
