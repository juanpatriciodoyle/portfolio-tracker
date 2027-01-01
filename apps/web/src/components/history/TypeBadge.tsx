import { ArrowDownLeft, ArrowUpRight, MinusCircle, PlusCircle } from 'lucide-react';
import { useTranslation } from '../../i18n/useTranslation';
import type { TransactionType } from '../../contracts';

const BADGES = {
  BOUGHT: { label: 'tx.type.bought', tone: 'bought', Icon: ArrowUpRight },
  SOLD: { label: 'tx.type.sold', tone: 'sold', Icon: ArrowDownLeft },
  DEPOSIT: { label: 'tx.type.deposit', tone: 'deposit', Icon: PlusCircle },
  WITHDRAWAL: { label: 'tx.type.withdraw', tone: 'withdraw', Icon: MinusCircle },
} as const;

export default function TypeBadge({ type }: { type: TransactionType }) {
  const { t } = useTranslation();
  const { label, tone, Icon } = BADGES[type];
  return (
    <span className={`tx-badge tx-badge--${tone}`}>
      <Icon size={14} /> {t(label)}
    </span>
  );
}
