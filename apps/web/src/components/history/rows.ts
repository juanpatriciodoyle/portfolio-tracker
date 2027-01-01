import { displayLocale, formatCurrency } from '../../lib/money';
import type { EditableTransaction } from '../../lib/transactionRows';
import type { TransactionLog } from '../TransactionHistoryTable';

/** What the table and the cards are both given: one page of rows, and what their buttons do. */
export interface HistoryListProps {
  items: TransactionLog[];
  /** Which rows are shown, and in what order: rows are measured (and travel) only when this changes. */
  order: string;
  onEdit: (tx: EditableTransaction) => void;
  onDeleted: () => void;
  onStale: () => void;
}

/** Money paid in or taken out: it has no region or sector to show. */
export const isCashMovement = (tx: TransactionLog) => tx.type === 'DEPOSIT' || tx.type === 'WITHDRAWAL';

/** Every amount in the currency it was recorded in. */
export const money = (amount: number, tx: TransactionLog) => formatCurrency(amount, tx.currency || 'EUR');

export const dayOf = (tx: TransactionLog) => new Date(tx.date).toLocaleDateString(displayLocale(), { month: 'short', day: 'numeric', year: 'numeric' });
