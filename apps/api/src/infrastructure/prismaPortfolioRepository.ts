import { randomUUID } from 'node:crypto';
import type { PrismaClient } from '@prisma/client';
import type { LedgerAmendment, PortfolioOwner, PortfolioRepository, StoredPosition, StoredRealizedGain, StoredTransaction } from '../application/ports';
import type { NewPosition, NewRealizedGain, PositionChange, TransactionPlan } from '../domain/transactionPlan';
import { PortfolioSeal, SEALED_GAIN, SEALED_POSITION, SEALED_TRANSACTION } from './portfolioSeal';

/** Rows that tie, or have no order of their own, come in the order they were recorded: updating one must not move it. */
const AS_RECORDED: [{ createdAt: 'asc' }, { id: 'asc' }] = [{ createdAt: 'asc' }, { id: 'asc' }];

/**
 * The portfolio as tables (positions, transactions, realized gains), sealed row by row (see `portfolioSeal.ts`). Cash is
 * not stored here: it is replayed from the transactions. What a row says, its symbol included, is only known once it is
 * opened, so anything picked by symbol is picked here and not in the query.
 */
export class PrismaPortfolioRepository implements PortfolioRepository {
  constructor(private readonly prisma: PrismaClient, private readonly seal: PortfolioSeal) {}

  owner(userId: string): Promise<PortfolioOwner | null> {
    return this.prisma.user.findUnique({ where: { id: userId }, select: { id: true, country: true, baseCurrency: true } });
  }

  async transactions(userId: string): Promise<StoredTransaction[]> {
    const rows = await this.prisma.transaction.findMany({ where: { userId }, orderBy: [{ date: 'asc' }, ...AS_RECORDED] });
    return rows.map((row) => this.seal.open(SEALED_TRANSACTION, row, userId) as StoredTransaction);
  }

  transactionCount(userId: string): Promise<number> {
    return this.prisma.transaction.count({ where: { userId } });
  }

  positions(userId: string): Promise<StoredPosition[]> {
    return openPositions(this.prisma, this.seal, userId);
  }

  async realizedGains(userId: string): Promise<StoredRealizedGain[]> {
    const rows = await this.prisma.realizedGain.findMany({ where: { userId }, orderBy: [{ date: 'desc' }, ...AS_RECORDED] });
    return rows.map((row) => this.seal.open(SEALED_GAIN, row, userId));
  }

  async findPosition(userId: string, symbol: string): Promise<StoredPosition | null> {
    const wanted = symbol.toUpperCase();
    return (await this.positions(userId)).find((position) => position.symbol === wanted) ?? null;
  }

  record(userId: string, plan: TransactionPlan): Promise<StoredTransaction> {
    const { transaction, position, realizedGain } = plan;
    return this.prisma.$transaction(async (tx) => {
      const id = randomUUID();
      const saved = await tx.transaction.create({
        data: { id, userId, type: transaction.type, date: transaction.date, payload: this.seal.seal(SEALED_TRANSACTION, transaction, id, userId) },
      });
      if (position) await this.applyPositionChange(tx, userId, position);
      if (realizedGain) await this.createGain(tx, userId, realizedGain);
      return this.seal.open(SEALED_TRANSACTION, saved, userId) as StoredTransaction;
    });
  }

  amend(userId: string, amendment: LedgerAmendment): Promise<boolean> {
    return this.prisma.$transaction(async (tx) => {
      // Both writes are scoped to the owner: another person's transaction is simply not found.
      const row = await tx.transaction.findFirst({ where: { id: amendment.id, userId } });
      if (!row) return false;
      if (amendment.kind === 'delete') {
        const gone = await tx.transaction.deleteMany({ where: { id: amendment.id, userId } });
        if (gone.count !== 1) return false;
      } else {
        const changed = { ...this.seal.open(SEALED_TRANSACTION, row, userId), ...amendment.data };
        const touched = await tx.transaction.updateMany({
          where: { id: amendment.id, userId },
          data: { date: changed.date, payload: this.seal.seal(SEALED_TRANSACTION, changed, amendment.id, userId) },
        });
        if (touched.count !== 1) return false;
      }

      const { instrument } = amendment;
      if (!instrument) return true;
      const held = (await openPositions(tx, this.seal, userId))
        .filter((position) => position.symbol === instrument.symbol)
        .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
      const [keep, ...extra] = held;
      if (extra.length > 0) await tx.position.deleteMany({ where: { id: { in: extra.map((position) => position.id) } } });
      if (!instrument.position) {
        if (keep) await tx.position.delete({ where: { id: keep.id } });
      } else if (keep) {
        const { createdAt } = instrument.position;
        await tx.position.update({
          where: { id: keep.id },
          // The instrument keeps its own symbol; everything else is as the ledger now says.
          data: { createdAt, payload: this.seal.seal(SEALED_POSITION, { ...instrument.position, symbol: keep.symbol }, keep.id, userId) },
        });
      } else {
        await this.createPosition(tx, userId, instrument.position);
      }

      const gains = await tx.realizedGain.findMany({ where: { userId } });
      const stale = gains.filter((gain) => this.seal.open(SEALED_GAIN, gain, userId).symbol === instrument.symbol).map((gain) => gain.id);
      if (stale.length > 0) await tx.realizedGain.deleteMany({ where: { id: { in: stale } } });
      for (const gain of instrument.gains) await this.createGain(tx, userId, gain);
      return true;
    });
  }

  async usersWithTransactions(): Promise<string[]> {
    // Demo guests live for an hour and belong to nobody: no history is kept for them.
    const rows = await this.prisma.transaction.findMany({ where: { userId: { not: null }, user: { isGuest: false } }, distinct: ['userId'], select: { userId: true } });
    return rows.flatMap((row) => (row.userId === null ? [] : [row.userId]));
  }

  private async createPosition(tx: Tx, userId: string, position: NewPosition & { createdAt?: Date }): Promise<void> {
    const id = randomUUID();
    await tx.position.create({ data: { id, userId, createdAt: position.createdAt, payload: this.seal.seal(SEALED_POSITION, position, id, userId) } });
  }

  private async createGain(tx: Tx, userId: string, gain: NewRealizedGain): Promise<void> {
    const id = randomUUID();
    await tx.realizedGain.create({ data: { id, userId, date: gain.date, createdAt: gain.createdAt, payload: this.seal.seal(SEALED_GAIN, gain, id, userId) } });
  }

  private async applyPositionChange(tx: Tx, userId: string, change: PositionChange): Promise<void> {
    switch (change.kind) {
      case 'open':
        await this.createPosition(tx, userId, change.data);
        return;
      case 'grow':
      case 'shrink': {
        const row = await tx.position.findUniqueOrThrow({ where: { id: change.id } });
        const changed = { ...this.seal.open(SEALED_POSITION, row, userId), quantity: change.quantity, investedAmount: change.investedAmount };
        await tx.position.update({ where: { id: change.id }, data: { payload: this.seal.seal(SEALED_POSITION, changed, change.id, userId) } });
        return;
      }
      case 'close':
        await tx.position.delete({ where: { id: change.id } });
        return;
    }
  }
}

type Tx = Parameters<Parameters<PrismaClient['$transaction']>[0]>[0];

async function openPositions(db: Tx | PrismaClient, seal: PortfolioSeal, userId: string): Promise<StoredPosition[]> {
  const rows = await db.position.findMany({ where: { userId }, orderBy: AS_RECORDED });
  return rows.map((row) => seal.open(SEALED_POSITION, row, userId));
}
