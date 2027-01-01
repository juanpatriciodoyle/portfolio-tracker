import { addDays, calendarDateOf, MAX_TRANSACTION_AMOUNT, type TransactionType } from '../../contracts';
import type { MessageKey } from '../../i18n/catalogs';
import type { EditableTransaction } from '../../lib/transactionRows';

export type TransactionErrors = Partial<Record<'quantity' | 'amount' | 'fee' | 'date', MessageKey>>;

const EARLIEST_DAY = '1900-01-01';

/** The latest day the server takes: tomorrow (UTC), so a person ahead of it can still log today. */
export const latestDay = (now: Date): string => addDays(calendarDateOf(now), 1);

interface Written {
  type: TransactionType;
  quantity: string;
  amount: string;
  fee: string;
  date: string;
  latest: string;
  /** The transaction being corrected: what stays as it was is not sent, so it is not checked. */
  editing?: EditableTransaction;
}

/**
 * What is written in a field and the server would refuse (see `recordTransactionRequest`). An empty field is not an error:
 * `missingFields` asks for it.
 */
export function transactionFieldErrors({ type, quantity, amount, fee, date, latest, editing }: Written): TransactionErrors {
  const errors: TransactionErrors = {};
  const trades = type === 'BOUGHT' || type === 'SOLD';
  const changed = (value: string, was: string | number | null | undefined) => value !== '' && (!editing || value !== String(was));

  if (trades && changed(quantity, editing?.quantity ?? 1) && !(Number(quantity) > 0)) errors.quantity = 'tx.err.quantity';

  if (changed(amount, editing?.amount)) {
    const paid = Number(amount);
    if (paid < 0) errors.amount = 'tx.err.amountNegative';
    else if (paid > MAX_TRANSACTION_AMOUNT) errors.amount = 'form.amountTooLarge';
    // A purchase or a sale can be for nothing; moving no cash, or a correction to zero, cannot.
    else if (paid === 0 && (editing || !trades)) errors.amount = 'tx.err.amountZero';
  }

  if (changed(fee, editing?.fee)) {
    if (Number(fee) < 0) errors.fee = 'tx.err.feeNegative';
    else if (Number(fee) > MAX_TRANSACTION_AMOUNT) errors.fee = 'form.amountTooLarge';
  }

  if (changed(date, editing?.date.slice(0, 10)) && (date < EARLIEST_DAY || date > latest)) errors.date = 'tx.err.date';

  return errors;
}
