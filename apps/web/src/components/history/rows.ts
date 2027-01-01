import type { TransactionDto } from '../../contracts';
import { formatCalendarDate, formatCurrency } from '../../lib/money';
import type { EditableTransaction } from '../../lib/transactionRows';

/** What the table and the cards are both given: one page of rows, and what their buttons do. */
export interface HistoryListProps {
  items: TransactionDto[];
  /** Which rows are shown, and in what order: rows are measured (and travel) only when this changes. */
  order: string;
  onEdit: (tx: EditableTransaction) => void;
  onDeleted: () => void;
  onStale: () => void;
}

/** Money paid in or taken out: it has no region or sector to show. */
export const isCashMovement = (tx: TransactionDto) => tx.type === 'DEPOSIT' || tx.type === 'WITHDRAWAL';

/** Every amount in the currency it was recorded in. */
export const money = (amount: number, tx: TransactionDto) => formatCurrency(amount, tx.currency || 'EUR');

/** The day it was recorded for, whatever the time zone: the same day the correction form shows. */
export const dayOf = (tx: TransactionDto) => formatCalendarDate(tx.date.slice(0, 10));
