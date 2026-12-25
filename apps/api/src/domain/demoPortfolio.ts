import type { LedgerRow } from './ledgerAmendment';
import { rebuildInstrument } from './ledgerAmendment';
import { totalAmountOf, type NewPosition, type NewRealizedGain, type TransactionCommand } from './transactionPlan';

/**
 * What every demo guest's portfolio is made of: a made-up family doctor in Spain, saving about €400 a month through four years
 * of residency (MIR) and about €1,200 a month since. Pure data: the guest seed writes a copy of it for each new guest, and the
 * positions and closed sales are worked out from the transactions by the app's own rules, so they cannot disagree.
 * Dates are fixed, so the demo reads the same every time. Prices are near what each instrument cost that month.
 */

interface Instrument {
  readonly symbol: string;
  readonly name: string;
  readonly assetClass: string;
  readonly region: string;
  readonly sector: string;
}

const WORLD_FUND: Instrument = { symbol: 'VWCE.DE', name: 'Vanguard FTSE All-World UCITS ETF', assetClass: 'ETF', region: 'Global', sector: 'Diversified' };
const SP500_FUND: Instrument = { symbol: 'VUAA.DE', name: 'Vanguard S&P 500 UCITS ETF', assetClass: 'ETF', region: 'North America', sector: 'Diversified' };
const SANTANDER: Instrument = { symbol: 'SAN.MC', name: 'Banco Santander, S.A.', assetClass: 'Stock', region: 'Spain', sector: 'Financials' };
const IBERDROLA: Instrument = { symbol: 'IBE.MC', name: 'Iberdrola, S.A.', assetClass: 'Stock', region: 'Spain', sector: 'Energy' };
const INDITEX: Instrument = { symbol: 'ITX.MC', name: 'Inditex, S.A.', assetClass: 'Stock', region: 'Spain', sector: 'Consumer' };
const GRIFOLS: Instrument = { symbol: 'GRF.MC', name: 'Grifols, S.A.', assetClass: 'Stock', region: 'Spain', sector: 'Healthcare' };
const APPLE: Instrument = { symbol: 'AAPL', name: 'Apple Inc.', assetClass: 'Stock', region: 'North America', sector: 'Technology' };
const BITCOIN: Instrument = { symbol: 'BTC-USD', name: 'Bitcoin', assetClass: 'Crypto', region: 'Global', sector: 'Cryptocurrency' };

/** The demo is a Spanish account: everything is bought and valued in euros. */
export const DEMO_CURRENCY = 'EUR';

export interface DemoTransaction extends Omit<TransactionCommand, 'paidWithCash' | 'notes'> {
  readonly totalAmount: number;
  readonly notes?: string;
}

const cents = (value: number) => Math.round(value * 100) / 100;

function entry(type: DemoTransaction['type'], day: string, instrument: Instrument, quantity: number, amount: number, fee: number, notes?: string): DemoTransaction {
  return { type, ...instrument, quantity, amount, fee, totalAmount: totalAmountOf(type, amount, fee), currency: DEMO_CURRENCY, date: new Date(`${day}T10:00:00.000Z`), ...(notes ? { notes } : {}) };
}

const cash = (name: string): Instrument => ({ symbol: 'CASH', name, assetClass: 'Cash', region: 'Global', sector: 'Financials' });
const deposit = (day: string, amount: number, name = 'Monthly savings') => entry('DEPOSIT', day, cash(name), 1, amount, 0);
const withdrawal = (day: string, amount: number, name: string) => entry('WITHDRAWAL', day, cash(name), 1, amount, 0);
/** A dividend is something the holdings earned, not money the person put in: the note is what tells them apart. */
const dividend = (day: string, amount: number, from: string) => entry('DEPOSIT', day, cash(`${from} dividend`), 1, amount, 0, `Dividend from ${from}`);
const buy = (day: string, instrument: Instrument, quantity: number, price: number, fee = 1) => entry('BOUGHT', day, instrument, quantity, cents(quantity * price), fee);
const sell = (day: string, instrument: Instrument, quantity: number, price: number, fee = 2) => entry('SOLD', day, instrument, quantity, cents(quantity * price), fee);

export const DEMO_TRANSACTIONS: readonly DemoTransaction[] = [
  // --- Residency in Zaragoza: a little each quarter ---
  deposit('2021-06-01', 3500, 'Savings from before residency'),
  buy('2021-06-07', WORLD_FUND, 18, 95.36),
  buy('2021-06-07', GRIFOLS, 60, 21.44, 2),
  deposit('2021-09-01', 1200),
  deposit('2021-12-01', 1200),
  buy('2021-12-09', WORLD_FUND, 16, 99.94),
  deposit('2022-03-01', 1200),
  buy('2022-03-08', SANTANDER, 450, 2.82, 2),
  deposit('2022-06-01', 1200),
  buy('2022-06-07', WORLD_FUND, 14, 98.69),
  deposit('2022-09-01', 1200),
  buy('2022-10-06', IBERDROLA, 110, 10.78, 2),
  deposit('2022-12-01', 1200),
  buy('2023-01-10', WORLD_FUND, 13, 95.12),
  deposit('2023-03-01', 1200),
  dividend('2023-05-02', 31.5, 'Santander'),
  deposit('2023-06-01', 1200),
  buy('2023-06-08', WORLD_FUND, 13, 103.58),
  deposit('2023-09-01', 1200),
  buy('2023-10-09', INDITEX, 35, 37.83, 2),
  deposit('2023-12-01', 1200),
  buy('2024-01-09', WORLD_FUND, 11, 114.22),
  deposit('2024-03-01', 1200),
  dividend('2024-05-02', 68.4, 'Iberdrola'),
  deposit('2024-06-01', 1200),
  buy('2024-06-07', WORLD_FUND, 10, 123.5),
  withdrawal('2024-08-01', 1500, 'Summer trip'),
  deposit('2024-09-01', 1200),
  deposit('2024-12-01', 1200),
  buy('2024-12-09', APPLE, 5, 223.9),
  deposit('2025-03-01', 1200),
  buy('2025-03-07', BITCOIN, 0.012, 81128, 3),
  sell('2025-04-08', GRIFOLS, 20, 9.47),

  // --- Family doctor in Valladolid: three times as much ---
  deposit('2025-07-01', 3600),
  buy('2025-07-08', WORLD_FUND, 20, 136.4),
  buy('2025-09-08', SP500_FUND, 18, 113.77),
  deposit('2025-10-01', 3600),
  buy('2025-10-08', WORLD_FUND, 16, 145.54),
  dividend('2025-11-03', 74.2, 'Santander'),
  deposit('2026-01-02', 3600),
  sell('2026-01-09', SANTANDER, 200, 10.79),
  buy('2026-01-12', SP500_FUND, 25, 111.9),
  deposit('2026-04-01', 3600),
  buy('2026-04-09', WORLD_FUND, 18, 147.8),
  dividend('2026-05-04', 92.6, 'Iberdrola'),
  deposit('2026-07-01', 3600),
  buy('2026-07-08', SP500_FUND, 20, 124.82),
  deposit('2026-10-01', 3600),
  buy('2026-10-08', WORLD_FUND, 15, 166.3),
  buy('2026-11-06', WORLD_FUND, 30, 169.1),
];

/**
 * The transactions as they are written for a guest. The buys were paid from the deposits above, so each draws on cash instead of
 * counting as new money put in. The one list the guest's rows, positions, sales and illustrative history are all built from.
 */
export const DEMO_LEDGER = DEMO_TRANSACTIONS.map((transaction) => ({ ...transaction, paidWithCash: transaction.type === 'BOUGHT' }));

const rows: readonly LedgerRow[] = DEMO_LEDGER.map((transaction, index) => ({
  ...transaction,
  id: String(index).padStart(3, '0'),
  notes: transaction.notes ?? null,
  createdAt: transaction.date,
}));
const rebuilt = [...new Set(rows.filter((row) => row.symbol !== 'CASH').map((row) => row.symbol))].map((symbol) => rebuildInstrument(rows, symbol));

export const DEMO_POSITIONS: readonly NewPosition[] = rebuilt.flatMap((instrument) => (instrument.position ? [instrument.position] : []));
export const DEMO_REALIZED_GAINS: readonly NewRealizedGain[] = rebuilt.flatMap((instrument) => instrument.gains);

/**
 * DEMO ONLY. What one unit of each demo holding is worth in euros, used when today's market price cannot be read, so the
 * illustrative history still ends at a believable figure. Real accounts never use these.
 */
export const DEMO_REFERENCE_PRICES: Readonly<Record<string, number>> = {
  'VWCE.DE': 170,
  'VUAA.DE': 133,
  'SAN.MC': 10.7,
  'IBE.MC': 23.9,
  'ITX.MC': 59.7,
  'GRF.MC': 10,
  AAPL: 298,
  'BTC-USD': 42600,
};

/**
 * DEMO ONLY. Where the world-index fund stood when the demo begins, and a fallback for where it stands now (euros per unit).
 * The start is chosen so the index ends a little ahead of the demo portfolio (about 4% of its value), the honest and unalarming
 * story: close to a plain index fund, not far behind it. The end follows the market when its price can be read.
 */
export const DEMO_REFERENCE_INDEX = { startPrice: 65, endPrice: 132 } as const;
