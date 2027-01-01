import * as m from 'motion/react-m';
import { dataLabel } from '../../i18n/dataLabels';
import { useTranslation } from '../../i18n/useTranslation';
import { MOVE } from '../../lib/motionTokens';
import TransactionRowActions from '../TransactionRowActions';
import TypeBadge from './TypeBadge';
import { dayOf, isCashMovement, money, type HistoryListProps } from './rows';

/** The history as a table, one transaction to a row. */
export default function HistoryRows({ items, order, onEdit, onDeleted, onStale }: HistoryListProps) {
  const { t } = useTranslation();
  return (
    <div className="history-scroll">
      <table className="history-table">
        <thead>
          <tr>
            <th>{t('history.col.date')}</th>
            <th>{t('history.col.action')}</th>
            <th>{t('history.col.symbol')}</th>
            <th>{t('history.col.assetClass')}</th>
            <th>{t('history.col.regionSector')}</th>
            <th className="history-table__figure">{t('history.col.fee')}</th>
            <th className="history-table__figure">{t('history.col.total')}</th>
            <th>
              <span className="visually-hidden">{t('history.col.actions')}</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {items.map((tx) => (
            <m.tr key={tx.id} layout="position" layoutDependency={order} transition={MOVE} className="tx-row">
              <td className="history-table__date">{dayOf(tx)}</td>
              <td>
                <TypeBadge type={tx.type} />
              </td>
              <td className="history-table__symbol">{tx.symbol}</td>
              <td>{dataLabel(t, 'assetClass', tx.assetClass)}</td>
              <td>
                {isCashMovement(tx) ? (
                  '—'
                ) : (
                  <>
                    {dataLabel(t, 'region', tx.region)} • <span className="history-table__sector">{dataLabel(t, 'sector', tx.sector)}</span>
                  </>
                )}
              </td>
              <td className="history-table__figure">{money(tx.fee, tx)}</td>
              <td className="history-table__figure history-table__total">{money(tx.amount, tx)}</td>
              <td className="history-table__actions">
                <TransactionRowActions tx={tx} onEdit={onEdit} onDeleted={onDeleted} onStale={onStale} />
              </td>
            </m.tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
