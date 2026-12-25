import type { PrismaClient } from '@prisma/client';
import type { PortfolioSeal } from './portfolioSeal';

const BATCH = 500;

/**
 * Seals the daily readings stored before readings were sealed, and says how many. (The other portfolio tables cannot
 * hold anything unsealed: their readable columns are gone.) Safe to run again: a sealed reading is a string and is left.
 */
export async function sealExistingReadings(prisma: PrismaClient, seal: PortfolioSeal): Promise<number> {
  let sealed = 0;
  for (let after: string | undefined; ; ) {
    // In id order, a batch at a time, so years of readings are never held in memory at once.
    const rows = await prisma.portfolioSnapshot.findMany({ where: after === undefined ? {} : { id: { gt: after } }, orderBy: { id: 'asc' }, take: BATCH });
    for (const row of rows) {
      if (typeof row.values !== 'object' || row.values === null) continue;
      const day = row.day.toISOString().slice(0, 10);
      await prisma.portfolioSnapshot.update({ where: { id: row.id }, data: { values: seal.sealReading(row.values, day, row.userId) } });
      sealed += 1;
    }
    if (rows.length < BATCH) return sealed;
    after = rows[rows.length - 1].id;
  }
}
