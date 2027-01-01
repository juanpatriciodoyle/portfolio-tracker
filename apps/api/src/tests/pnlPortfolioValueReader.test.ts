import type { PortfolioService } from '../application/portfolioService';
import { PnlPortfolioValueReader } from '../infrastructure/pnlPortfolioValueReader';

describe('what the portfolio is worth, for the other features', () => {
  it('is the net worth in cents, in the person’s currency', async () => {
    const overview = jest.fn(async () => ({ netWorth: 1234.567, baseCurrency: 'USD' }));
    const reader = new PnlPortfolioValueReader({ overview } as unknown as PortfolioService);

    expect(await reader.netWorth('alice')).toEqual({ amountMinor: 123457, currency: 'USD' });
    expect(overview).toHaveBeenCalledWith('alice');
  });
});
