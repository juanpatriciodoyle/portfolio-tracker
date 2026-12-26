import type { MessageKey } from '../i18n/catalogs';
import { checkSaleQuantity } from './saleRules';

/** `wrongQuantity` is a quantity that is written but will not do: none, or more than is held. */
export type MissingField = 'instrument' | 'holding' | 'quantity' | 'wrongQuantity' | 'amount' | 'date' | 'region' | 'fee';

export interface TransactionFields {
  type: 'BOUGHT' | 'SOLD' | 'DEPOSIT' | 'WITHDRAWAL';
  symbol: string;
  quantity: string;
  amount: string;
  fee: string;
  /** `YYYY-MM-DD`, empty while it is not a date. */
  date: string;
  region: string;
  /** What is being sold and how much of it is held; null until it is picked. */
  selling: { quantity: number } | null;
  /** A correction: what was traded is settled, and only its figures can be missing. */
  correcting?: boolean;
}

/** What each missing field asks for, in the line beside the button. */
export const MISSING_HINT: Record<MissingField, MessageKey> = {
  instrument: 'tx.missing.instrument',
  holding: 'tx.missing.holding',
  quantity: 'tx.missing.quantity',
  wrongQuantity: 'tx.missing.wrongQuantity',
  amount: 'tx.missing.amount',
  date: 'tx.missing.date',
  region: 'tx.missing.region',
  fee: 'tx.missing.fee',
};

const numberIn = (text: string) => (text.trim() === '' ? Number.NaN : Number(text));

/**
 * What a transaction still needs before it can be saved, in the order the form asks for it. A purchase or a sale can be for
 * nothing (a free share, a holding written off); moving no cash is not a transaction, and a correction takes no zero.
 */
export function missingFields({ type, symbol, quantity, amount, fee, date, region, selling, correcting = false }: TransactionFields): MissingField[] {
  const trades = type === 'BOUGHT' || type === 'SOLD';
  const missing: MissingField[] = [];

  if (!correcting && type === 'BOUGHT' && symbol.trim() === '') missing.push('instrument');
  if (!correcting && type === 'SOLD' && selling === null) missing.push('holding');

  const units = type === 'SOLD' && selling !== null ? checkSaleQuantity(quantity, selling.quantity).ok : numberIn(quantity) > 0;
  if (trades && !units) missing.push(quantity.trim() === '' ? 'quantity' : 'wrongQuantity');

  const paid = numberIn(amount);
  if (!(trades && !correcting ? paid >= 0 : paid > 0)) missing.push('amount');

  if (Number.isNaN(Date.parse(date))) missing.push('date');
  if (!correcting && type === 'BOUGHT' && region === '') missing.push('region');
  if (fee.trim() !== '' && !(numberIn(fee) >= 0)) missing.push('fee');

  return missing;
}
