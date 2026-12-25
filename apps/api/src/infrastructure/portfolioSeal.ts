import { z } from 'zod';
import { PayloadVault } from '../application/payloadVault';
import { AesGcmFieldCipher } from './aesGcmFieldCipher';

/**
 * Encryption of the portfolio's rows, with the same key and the same scheme as the profile: each payload is bound to its
 * table, its row and its owner. What a row says (instrument, amounts, notes) exists only inside its payload; the database
 * keeps in the clear whose it is, its dates and, for a transaction, its kind.
 *
 * The key comes from the environment (PROFILE_ENCRYPTION_KEY) and nowhere else. Losing it loses the portfolios.
 */

const instrument = { symbol: z.string(), assetClass: z.string(), region: z.string(), sector: z.string() };

/** What is left out is filled with the values a row has always had by default. */
export const SEALED_TRANSACTION = {
  table: 'Transaction',
  schema: z.object({
    symbol: z.string(),
    name: z.string().nullish().transform((value) => value ?? null),
    assetClass: z.string().default('Stock'),
    region: z.string().default('Europe'),
    sector: z.string().default('Technology'),
    quantity: z.number().default(1),
    amount: z.number(),
    fee: z.number().default(0),
    totalAmount: z.number(),
    paidWithCash: z.boolean().default(false),
    currency: z.string().default('EUR'),
    notes: z.string().nullish().transform((value) => value ?? null),
  }),
} as const;

export const SEALED_POSITION = {
  table: 'Position',
  schema: z.object({ ...instrument, name: z.string(), quantity: z.number(), investedAmount: z.number() }),
} as const;

export const SEALED_GAIN = {
  table: 'RealizedGain',
  schema: z.object({ ...instrument, investedAmount: z.number(), returnedAmount: z.number(), realizedPnl: z.number(), realizedPnlPercent: z.number() }),
} as const;

const SNAPSHOT_TABLE = 'PortfolioSnapshot';

interface SealedKind<Schema extends z.ZodObject> {
  readonly table: string;
  readonly schema: Schema;
}

export class PortfolioSeal {
  constructor(private readonly vault: PayloadVault) {}

  static fromKey(base64Key: string): PortfolioSeal {
    return new PortfolioSeal(new PayloadVault(new AesGcmFieldCipher(Buffer.from(base64Key, 'base64'))));
  }

  /** The payload of a row. `fields` may hold more than is sealed: only what the kind names goes in. */
  seal<Schema extends z.ZodObject>(kind: SealedKind<Schema>, fields: object, rowId: string, userId: string): string {
    return this.vault.seal(kind.schema.parse(fields), { table: kind.table, rowId, userId });
  }

  /** A stored row as the application knows it: its columns and what its payload says. */
  open<Schema extends z.ZodObject, Row extends { id: string; payload: string }>(kind: SealedKind<Schema>, row: Row, userId: string): Omit<Row, 'payload'> & z.output<Schema> {
    const { payload, ...columns } = row;
    return { ...columns, ...this.vault.open(kind.schema, payload, { table: kind.table, rowId: row.id, userId }) };
  }

  /** A day's reading is one JSON column: sealed, it is that JSON as a string. */
  sealReading(values: object, day: string, userId: string): string {
    return this.vault.seal(values, { table: SNAPSHOT_TABLE, rowId: day, userId });
  }

  /**
   * The reading's values; null when it cannot be read back (a gap is honest, a guess is not). A reading stored before
   * readings were sealed is still plain JSON, until the server seals it at start.
   */
  openReading<Schema extends z.ZodType>(schema: Schema, stored: unknown, day: string, userId: string): z.output<Schema> | null {
    if (typeof stored !== 'string') {
      const plain = schema.safeParse(stored);
      return plain.success ? plain.data : null;
    }
    try {
      return this.vault.open(schema, stored, { table: SNAPSHOT_TABLE, rowId: day, userId });
    } catch {
      return null;
    }
  }
}
