import * as m from 'motion/react-m';
import { dataLabel } from '../../i18n/dataLabels';
import { useTranslation } from '../../i18n/useTranslation';
import { MOVE } from '../../lib/motionTokens';
import TransactionRowActions from '../TransactionRowActions';
import TypeBadge from './TypeBadge';
import { dayOf, isCashMovement, money, type HistoryListProps } from './rows';

/** The history where the table's columns would not fit. */
export default function HistoryCards({ items, order, onEdit, onDeleted, onStale }: HistoryListProps) {
  const { t } = useTranslation();
  return (
    <ul className="tx-cards">
      {items.map((tx) => (
        <m.li key={tx.id} layout="position" layoutDependency={order} transition={MOVE} className="tx-card">
          <div className="tx-card__top">
            <span className="tx-card__symbol">{tx.symbol}</span>
            <TypeBadge type={tx.type} />
          </div>
          <span className="tx-card__amount">{money(tx.amount, tx)}</span>
          <p className="tx-card__meta">
            {dayOf(tx)} · {dataLabel(t, 'assetClass', tx.assetClass)}
            {!isCashMovement(tx) && ` · ${dataLabel(t, 'region', tx.region)} · ${dataLabel(t, 'sector', tx.sector)}`}
          </p>
          {tx.fee > 0 && (
            <p className="tx-card__fee">
              {t('history.col.fee')}: {money(tx.fee, tx)}
            </p>
          )}
          <div className="tx-card__actions">
            <TransactionRowActions tx={tx} onEdit={onEdit} onDeleted={onDeleted} onStale={onStale} />
          </div>
        </m.li>
      ))}
    </ul>
  );
}
