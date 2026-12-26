import type { PrismaClient } from '@prisma/client';
import type { InflationService } from '../application/inflationService';
import type { PortfolioService } from '../application/portfolioService';
import { createPrismaPortfolioDeps } from '../infrastructure/prismaPortfolioDeps';
import type { PortfolioSeal } from '../infrastructure/portfolioSeal';

const PUBLISHED = { percent: 4, month: '2026-11' };

function build(user: { country?: string; annualInflationRate?: number; inflationRateTyped?: boolean } = {}, latest: typeof PUBLISHED | null = PUBLISHED) {
  const stored = { id: 'u1', country: 'Spain', baseCurrency: 'EUR', annualInflationRate: 2.8, inflationRateTyped: false, ...user };
  const update = jest.fn(async ({ data }: { data: object }) => ({ ...stored, ...data }));
  const prisma = { user: { findUnique: async () => stored, update } } as unknown as PrismaClient;
  const portfolio = { overview: async () => ({ netWorth: 1, country: stored.country }), cashBalance: async () => 0 } as unknown as PortfolioService;
  const inflation = { latest: async () => latest, refresh: async () => undefined, published: async () => [] } as unknown as InflationService;
  return { deps: createPrismaPortfolioDeps(prisma, portfolio, {} as PortfolioSeal, inflation), update };
}

describe('the inflation a person sees', () => {
  it('is the published figure unless they typed their own, whatever is stored', async () => {
    const { deps } = build();

    await expect(deps.overview('u1')).resolves.toMatchObject({ netWorth: 1, country: 'Spain', annualInflationRate: 4, inflationRateTyped: false, publishedInflation: PUBLISHED });
    await expect(deps.getSettings('u1')).resolves.toMatchObject({ annualInflationRate: 4, cashBalance: 0 });
  });

  it('is their own once typed', async () => {
    const { deps } = build({ annualInflationRate: 9, inflationRateTyped: true });

    await expect(deps.overview('u1')).resolves.toMatchObject({ annualInflationRate: 9, publishedInflation: PUBLISHED });
  });

  it('is left out, rather than stood in for, while nothing is published', async () => {
    const { deps } = build({}, null);

    const overview = (await deps.overview('u1')) as { annualInflationRate?: number };

    expect(overview.annualInflationRate).toBeUndefined();
  });

  it('names the country a former choice stands for', async () => {
    const { deps } = build({ country: 'Germany / Eurozone' });

    await expect(deps.overview('u1')).resolves.toMatchObject({ country: 'Germany' });
  });

  it.each<[string, number | null | undefined, object]>([
    ['a number is theirs from now on', 9, { annualInflationRate: 9, inflationRateTyped: true }],
    ['null goes back to the published figure', null, { inflationRateTyped: false }],
    ['nothing said leaves it be', undefined, {}],
  ])('%s', async (_label, annualInflationRate, saved) => {
    const { deps, update } = build();

    await deps.updateSettings('u1', { country: 'Spain', annualInflationRate });

    expect(update).toHaveBeenCalledWith({ where: { id: 'u1' }, data: { country: 'Spain', ...saved } });
  });
});
