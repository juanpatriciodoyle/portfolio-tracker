import type { MessageKey } from '../../i18n/catalogs';
import type { ColumnKey } from '../../lib/holdingsColumns';
import type { SortKey } from '../../lib/holdingsRows';

/**
 * The base width of each column, in px. The table is never narrower than the shown ones add up to, and whatever room it
 * has is shared in this proportion. Set here and not read from the rows, so a new order or a search moves no column.
 * The four shown by default are tight on purpose: together they fit a 721px screen, the name's share of them keeps a long
 * fund name on one line at 1024px, and the value's holds an amount in the tens of millions, as pesos run.
 */
export const COLUMN_BASE_WIDTH: Record<SortKey, number> = {
  name: 235,
  value: 145,
  profit: 140,
  share: 110,
  units: 120,
  held: 180,
  paid: 160,
  paidPerShare: 180,
  pricePerShare: 180,
  yearlyReturn: 200,
};

/** The heading of each column, and the one-sentence explanation of the words that need one. */
export const COLUMN_LABEL: Record<ColumnKey, MessageKey> = {
  value: 'holdings.col.value',
  profit: 'holdings.col.profit',
  share: 'holdings.col.share',
  units: 'holdings.col.units',
  held: 'holdings.col.held',
  paid: 'holdings.col.paid',
  paidPerShare: 'holdings.col.paidPerShare',
  pricePerShare: 'holdings.col.pricePerShare',
  yearlyReturn: 'holdings.col.yearlyReturn',
};

export const COLUMN_HELP: Partial<Record<ColumnKey, MessageKey>> = {
  profit: 'holdings.help.profit',
  paid: 'holdings.help.paid',
  yearlyReturn: 'holdings.help.yearlyReturn',
};
