import { PrismaClient } from '@prisma/client';
import { PortfolioSeal } from '../infrastructure/portfolioSeal';
import { PrismaSnapshotRepository } from '../infrastructure/prismaSnapshotRepository';
import { sealExistingReadings } from '../infrastructure/sealExistingReadings';

/** Against a real, disposable database (see `npm run test:integration`). */
const url = process.env.TEST_DATABASE_URL;

if (!url) {
  describe.skip('sealing the readings already stored (set TEST_DATABASE_URL to run)', () => {
    it('needs a disposable database', () => undefined);
  });
} else {
  const prisma = new PrismaClient({ datasources: { db: { url } } });
  const seal = PortfolioSeal.fromKey(Buffer.alloc(32, 9).toString('base64'));
  const createdUsers: string[] = [];

  afterAll(async () => {
    await prisma.user.deleteMany({ where: { id: { in: createdUsers } } });
    await prisma.$disconnect();
  });

  describe('sealing the readings stored before readings were sealed', () => {
    it('keeps each one reading the same, leaves none in the clear, and has nothing to do the second time', async () => {
      const userId = (await prisma.user.create({ data: { email: `seal-${crypto.randomUUID()}@example.invalid` } })).id;
      createdUsers.push(userId);
      const values = { totalValue: 700, holdingsValue: 650, cash: 50, moneyPutIn: 500, benchmarkPrice: 99 };
      await prisma.portfolioSnapshot.create({ data: { userId, day: new Date('2026-03-01T00:00:00Z'), currency: 'EUR', values } });
      const snapshots = new PrismaSnapshotRepository(prisma, seal);
      const before = await snapshots.list(userId);

      expect(await sealExistingReadings(prisma, seal)).toBeGreaterThanOrEqual(1);

      expect(await snapshots.list(userId)).toEqual(before);
      const [stored] = await prisma.portfolioSnapshot.findMany({ where: { userId } });
      expect(typeof stored.values).toBe('string');
      expect(await sealExistingReadings(prisma, seal)).toBe(0);
    });
  });
}
