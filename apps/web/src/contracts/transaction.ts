// GENERATED FILE: do not edit. Source of truth: apps/api/src/contracts. Run `npm run contracts:sync` at the repo root.
import { z } from 'zod';
import { apiErrorResponse } from './errors';
import { MAX_AMOUNT_MINOR, portfolioCurrencySchema } from './primitives';

/** The four kinds of transaction. The words are the same in the database, the API and the screens. */
export const TRANSACTION_TYPES = ['BOUGHT', 'SOLD', 'DEPOSIT', 'WITHDRAWAL'] as const;
export const transactionType = z.enum(TRANSACTION_TYPES);
export type TransactionType = z.infer<typeof transactionType>;

const finiteNumber = z.coerce.number().refine(Number.isFinite, 'must be a number');

/** Transaction amounts travel in whole units of the currency, so the limit of the minor units is a hundred times smaller here. */
export const MAX_TRANSACTION_AMOUNT = MAX_AMOUNT_MINOR / 100;

const EARLIEST_TRANSACTION = Date.UTC(1900, 0, 1);
const MS_PER_DAY = 86_400_000;

/** From 1900 to the end of tomorrow (UTC): a person ahead of the server can still log today. */
const transactionDate = z
  .string()
  .max(40)
  .refine((value) => !Number.isNaN(Date.parse(value)), 'must be a date')
  .refine((value) => {
    const time = Date.parse(value);
    const endOfTomorrow = (Math.floor(Date.now() / MS_PER_DAY) + 2) * MS_PER_DAY;
    return Number.isNaN(time) || (time >= EARLIEST_TRANSACTION && time < endOfTomorrow);
  }, 'must be between 1900 and tomorrow');

const feeAmount = finiteNumber.pipe(z.number().min(0).max(MAX_TRANSACTION_AMOUNT));

/**
 * `POST /api/transactions`. The older clients send numbers as strings, so numbers are coerced here once and trusted afterwards.
 * `paidWithCash` only means something for a buy: it draws on the cash the person holds instead of bringing new money, and it is
 * refused (`INSUFFICIENT_CASH`) when there is not enough. Left out, a buy brings new money.
 */
export const recordTransactionRequest = z
  .object({
    type: transactionType,
    symbol: z.string().trim().max(40).optional(),
    name: z.string().max(200).optional(),
    assetClass: z.string().max(60).optional(),
    region: z.string().max(60).optional(),
    sector: z.string().max(60).optional(),
    quantity: finiteNumber.pipe(z.number().min(0)).optional(),
    amount: finiteNumber.pipe(z.number().min(0).max(MAX_TRANSACTION_AMOUNT)),
    fee: feeAmount.optional(),
    currency: portfolioCurrencySchema.optional(),
    notes: z.string().max(2000).optional(),
    date: transactionDate.optional(),
    paidWithCash: z.boolean().default(false),
  })
  .superRefine((request, context) => {
    // A deposit or a withdrawal needs neither; a trade is of something, and of some of it.
    if (request.type !== 'BOUGHT' && request.type !== 'SOLD') return;
    if (!request.symbol) context.addIssue({ code: 'custom', path: ['symbol'], message: 'a trade needs a symbol' });
    if (!(request.quantity !== undefined && request.quantity > 0)) context.addIssue({ code: 'custom', path: ['quantity'], message: 'a trade needs a quantity above zero' });
  });
export type RecordTransactionRequest = z.input<typeof recordTransactionRequest>;

/** How many transactions one page of the history can ask for, and how many it gets when it does not say. */
export const MAX_TRANSACTION_PAGE_SIZE = 100;
export const DEFAULT_TRANSACTION_PAGE_SIZE = 20;

/** `GET /api/transactions?page&pageSize&type&q`: newest first. `q` is looked for in the symbol, the region and the sector. */
export const transactionListQuery = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(MAX_TRANSACTION_PAGE_SIZE).default(DEFAULT_TRANSACTION_PAGE_SIZE),
  type: transactionType.optional(),
  q: z.string().trim().max(64).optional(),
});
export type TransactionListQuery = z.input<typeof transactionListQuery>;

export const transactionDto = z.object({
  id: z.string(),
  type: transactionType,
  symbol: z.string(),
  name: z.string().nullable(),
  assetClass: z.string(),
  region: z.string(),
  sector: z.string(),
  quantity: z.number(),
  amount: z.number(),
  fee: z.number(),
  totalAmount: z.number(),
  currency: z.string(),
  notes: z.string().nullable(),
  /** ISO timestamp. */
  date: z.string(),
  paidWithCash: z.boolean(),
});
export type TransactionDto = z.infer<typeof transactionDto>;

export const transactionPageResponse = z.object({
  items: z.array(transactionDto),
  page: z.number().int().positive(),
  pageSize: z.number().int().positive(),
  /** How many match `type` and `q`, over every page. */
  total: z.number().int().nonnegative(),
});
export type TransactionPageResponse = z.infer<typeof transactionPageResponse>;

/** 400 with this code: a purchase paid with cash needs more cash than the person holds in that currency. */
export const INSUFFICIENT_CASH = 'INSUFFICIENT_CASH';
export const insufficientCashErrorResponse = apiErrorResponse.extend({
  code: z.literal(INSUFFICIENT_CASH),
  currency: z.string(),
  /** What the person holds in `currency`, in minor units (cents). */
  availableMinor: z.number().int(),
});
export type InsufficientCashErrorResponse = z.infer<typeof insufficientCashErrorResponse>;

/**
 * `PATCH /api/transactions/:id`. Only what the person can correct: when it happened, how many units, what it cost, the fee, how it was
 * paid and the note. What was traded (the instrument) and what kind of transaction it was never change: delete it and log it again.
 * At least one field is needed; the rest stay as they are.
 */
export const updateTransactionRequest = z
  .object({
    date: transactionDate.optional(),
    quantity: finiteNumber.pipe(z.number().positive()).optional(),
    amount: finiteNumber.pipe(z.number().positive().max(MAX_TRANSACTION_AMOUNT)).optional(),
    fee: feeAmount.optional(),
    paidWithCash: z.boolean().optional(),
    notes: z.string().max(2000).optional(),
  })
  .refine((change) => Object.values(change).some((value) => value !== undefined), 'nothing to change');
export type UpdateTransactionRequest = z.input<typeof updateTransactionRequest>;

/** 409 with this code: the change would break a later transaction that depends on this one. */
export const TRANSACTION_REQUIRED_BY_LATER = 'TRANSACTION_REQUIRED_BY_LATER';
export const transactionRequiredByLaterErrorResponse = apiErrorResponse.extend({
  code: z.literal(TRANSACTION_REQUIRED_BY_LATER),
  /** The later transaction that would no longer hold: a sale without the units, or a cash purchase without the cash. */
  dependent: z.object({
    id: z.string(),
    type: transactionType,
    symbol: z.string(),
    /** Calendar day, `YYYY-MM-DD`. */
    date: z.string(),
  }),
});
export type TransactionRequiredByLaterErrorResponse = z.infer<typeof transactionRequiredByLaterErrorResponse>;
