import type { TransactionType } from '../contracts/transaction';

interface Listed {
  readonly type: TransactionType;
  readonly symbol: string;
  readonly region: string;
  readonly sector: string;
}

export interface TransactionFilter {
  readonly page: number;
  readonly pageSize: number;
  readonly type?: TransactionType;
  readonly q?: string;
}

/**
 * One page of the rows that match, kept in the order given. `q` is looked for in the symbol, the region and the sector,
 * whatever the case. A page past the end answers the last one, so removing its only row does not leave an empty screen.
 */
export function transactionPage<Row extends Listed>(rows: readonly Row[], { page, pageSize, type, q }: TransactionFilter) {
  const wanted = (q ?? '').toLowerCase();
  const matching = rows.filter(
    (row) => (type === undefined || row.type === type) && [row.symbol, row.region, row.sector].some((text) => text.toLowerCase().includes(wanted))
  );
  const shown = Math.min(page, Math.max(1, Math.ceil(matching.length / pageSize)));
  return { items: matching.slice((shown - 1) * pageSize, shown * pageSize), page: shown, pageSize, total: matching.length };
}
