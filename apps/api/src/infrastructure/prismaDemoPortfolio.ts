import { randomUUID } from 'node:crypto';
import type { PrismaClient } from '@prisma/client';
import type { DemoPortfolioWriter } from '../application/guestSeeder';
import { DEMO_LEDGER, DEMO_POSITIONS, DEMO_REALIZED_GAINS } from '../domain/demoPortfolio';
import { PortfolioSeal, SEALED_GAIN, SEALED_POSITION, SEALED_TRANSACTION } from './portfolioSeal';

/**
 * Writes a copy of the demo portfolio for one guest, in one transaction: a guest never starts with half of it.
 * It goes straight to the tables, sealed like anybody else's rows.
 */
export class PrismaDemoPortfolio implements DemoPortfolioWriter {
  constructor(private readonly db: PrismaClient, private readonly seal: PortfolioSeal) {}

  async write(userId: string): Promise<void> {
    await this.db.$transaction([
      this.db.transaction.createMany({
        data: DEMO_LEDGER.map((transaction) => {
          const id = randomUUID();
          return { id, userId, type: transaction.type, date: transaction.date, payload: this.seal.seal(SEALED_TRANSACTION, transaction, id, userId) };
        }),
      }),
      this.db.position.createMany({
        data: DEMO_POSITIONS.map((position) => {
          const id = randomUUID();
          return { id, userId, createdAt: position.createdAt, payload: this.seal.seal(SEALED_POSITION, position, id, userId) };
        }),
      }),
      this.db.realizedGain.createMany({
        data: DEMO_REALIZED_GAINS.map((gain) => {
          const id = randomUUID();
          // `createdAt` is when the holding that was sold had been opened: what inflation took from the sale is measured from it.
          return { id, userId, date: gain.date, createdAt: gain.createdAt, payload: this.seal.seal(SEALED_GAIN, gain, id, userId) };
        }),
      }),
    ]);
  }
}
