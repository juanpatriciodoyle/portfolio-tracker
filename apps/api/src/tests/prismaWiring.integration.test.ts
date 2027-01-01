import { PrismaClient } from '@prisma/client';
import { InflationService } from '../application/inflationService';
import { NEW_USER_DEFAULTS } from '../domain/newUser';
import { PrismaMonthlyInflationStore } from '../infrastructure/inflation/prismaMonthlyInflationStore';
import { PortfolioSeal } from '../infrastructure/portfolioSeal';
import { createInflationService, createPortfolioService, createPrismaPortfolioDeps } from '../infrastructure/prismaPortfolioDeps';
import { PrismaUsageStatistics } from '../infrastructure/prismaUsageStatistics';
import { PrismaUserRepository } from '../infrastructure/prismaUserRepository';

/**
 * What `index.ts` puts together, on a real, disposable Postgres database (see prismaRepository.integration.test.ts).
 *   TEST_DATABASE_URL=postgresql://... npm run test:integration
 */
const url = process.env.TEST_DATABASE_URL;

if (!url) {
  describe.skip('The Postgres wiring (set TEST_DATABASE_URL to run)', () => {
    it('needs a disposable database', () => undefined);
  });
} else {
  const prisma = new PrismaClient({ datasources: { db: { url } } });
  const created: string[] = [];
  const newAccount = async () => {
    const user = await new PrismaUserRepository(prisma).create(`hash-${crypto.randomUUID()}`, NEW_USER_DEFAULTS);
    created.push(user.id);
    return user.id;
  };

  // Public figures, shared by everyone: whatever an earlier run of the server left behind goes first.
  const clearFigures = () => prisma.monthlyInflation.deleteMany({ where: { country: { in: ['Spain', 'France', 'Atlantis'] } } });
  beforeAll(clearFigures);

  beforeEach(() => {
    jest.spyOn(console, 'log').mockImplementation(() => undefined);
    jest.spyOn(console, 'warn').mockImplementation(() => undefined);
  });

  afterAll(async () => {
    await prisma.user.deleteMany({ where: { id: { in: created } } });
    await clearFigures();
    await prisma.$disconnect();
  });

  describe('accounts in Postgres', () => {
    const users = new PrismaUserRepository(prisma);

    it('are found by the hash of their identity, which is all that is kept of it', async () => {
      const hash = `hash-${crypto.randomUUID()}`;
      expect(await users.findByIdentityHash(hash)).toBeNull();

      const account = await users.create(hash, NEW_USER_DEFAULTS);
      created.push(account.id);

      expect(await users.findByIdentityHash(hash)).toEqual({ id: account.id, country: 'Spain', hasPasskey: false, isGuest: false });
      expect(await users.identityHashOf(account.id)).toBe(hash);
      expect(await users.identityHashOf('no-such-account')).toBeNull();
    });

    it('remember when they last signed in', async () => {
      const id = await newAccount();
      const at = new Date('2026-12-01T09:30:00.000Z');

      await users.recordLogin(id, at);

      expect((await prisma.user.findUnique({ where: { id } }))?.lastLoginAt).toEqual(at);
    });
  });

  describe('usage figures in Postgres', () => {
    it('count a customer as recent only from their last sign-in on', async () => {
      const statistics = new PrismaUsageStatistics(prisma);
      const since = new Date('2050-01-01T00:00:00.000Z');
      const before = await statistics.countCustomersSignedInSince(since);

      await new PrismaUserRepository(prisma).recordLogin(await newAccount(), since);
      await new PrismaUserRepository(prisma).recordLogin(await newAccount(), new Date(since.getTime() - 1));

      expect(await statistics.countCustomersSignedInSince(since)).toBe(before + 1);
    });
  });

  describe('monthly price figures in Postgres', () => {
    const store = new PrismaMonthlyInflationStore(prisma);
    const fetchedAt = new Date('2026-12-01T00:00:00.000Z');
    const ours = async () => (await store.load()).filter((row) => ['Spain', 'France'].includes(row.country));

    it('are kept by country, the newer reading replacing the older', async () => {
      await store.save([{ country: 'Spain', months: [{ month: '2026-10', percent: 3 }], fetchedAt }]);
      await store.save([{ country: 'Spain', months: [{ month: '2026-11', percent: 4 }], fetchedAt }]);

      expect(await ours()).toEqual([{ country: 'Spain', months: [{ month: '2026-11', percent: 4 }], fetchedAt }]);
    });

    it('leave out a row that no longer reads', async () => {
      await prisma.monthlyInflation.create({ data: { country: 'France', months: 'not a list', fetchedAt } });
      await prisma.monthlyInflation.create({ data: { country: 'Atlantis', months: [], fetchedAt } });

      expect((await ours()).map((row) => row.country)).toEqual(['Spain']);
      expect((await store.load()).map((row) => row.country)).not.toContain('Atlantis');
    });
  });

  describe('the portfolio endpoints’ wiring', () => {
    const published = { month: '2026-11', percent: 4 };
    const inflation = new InflationService({
      annualRates: async () => ({}),
      monthly: { since: async () => new Map([['Spain' as const, [published]]]) },
      store: { load: async () => [], save: async () => undefined },
      now: () => new Date(),
    });
    const prices = { pricesFor: async () => new Map<string, number>() };
    const service = createPortfolioService(prisma, PortfolioSeal.fromKey(Buffer.alloc(32, 9).toString('base64')), prices, inflation);
    const deps = createPrismaPortfolioDeps(prisma, service, inflation);
    const deposit = { type: 'DEPOSIT' as const, symbol: 'DEPOSIT', quantity: 1, amount: 100, fee: 0, currency: 'EUR' as const, paidWithCash: false };

    it('records, lists, corrects and removes a transaction, and reads the figures it moved', async () => {
      const userId = await newAccount();

      await deps.recordTransaction({ ...deposit, userId });
      const listed = (await deps.listTransactions(userId, { page: 1, pageSize: 20 })) as { items: Array<{ id: string }>; total: number };
      expect(listed.total).toBe(1);

      await deps.updateTransaction({ userId, id: listed.items[0].id, change: { amount: 250 } });
      expect(await deps.overview(userId)).toMatchObject({ cashBalance: 250, country: 'Spain', annualInflationRate: 4, inflationRateTyped: false, publishedInflation: published });
      expect(await deps.history(userId)).toHaveProperty('points');
      expect(await deps.periodReturn(userId, '2020-01-01', '2020-02-01')).toBeDefined();

      await deps.deleteTransaction({ userId, id: listed.items[0].id });
      expect(await deps.listTransactions(userId, { page: 1, pageSize: 20 })).toMatchObject({ total: 0 });
    });

    it('saves the settings a person changes and answers what is published', async () => {
      const userId = await newAccount();

      await expect(deps.updateSettings(userId, { baseCurrency: 'USD', annualInflationRate: 9 })).resolves.toMatchObject({ baseCurrency: 'USD', annualInflationRate: 9, inflationRateTyped: true });
      await expect(deps.syncInflation('Spain')).resolves.toEqual(published);
      await expect(deps.publishedInflation()).resolves.toEqual([{ country: 'Spain', ...published }]);
    });

    it('answers the bare overview for an account that is gone', async () => {
      await expect(deps.overview('no-such-account')).resolves.not.toHaveProperty('publishedInflation');
    });

    it('builds the inflation service on the stored months, without asking anyone while they are fresh', async () => {
      await new PrismaMonthlyInflationStore(prisma).save([{ country: 'Spain', months: [published], fetchedAt: new Date() }]);
      const fetchSpy = jest.spyOn(global, 'fetch').mockRejectedValue(new TypeError('offline'));

      await expect(createInflationService(prisma).latest('Spain')).resolves.toEqual(published);
      expect(fetchSpy).not.toHaveBeenCalled();
    });
  });
}
