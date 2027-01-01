const search = jest.fn();
const quote = jest.fn();
jest.mock('yahoo-finance2', () => ({
  __esModule: true,
  default: class {
    search = (...args: unknown[]) => search(...args);
    quote = (...args: unknown[]) => quote(...args);
  },
}));

import { fetchLiveQuote, searchMarketTickers } from '../lib/financialFetcher';

describe('instruments Yahoo knows', () => {
  it('follow the local ones, each once, sorted into a kind and a sector', async () => {
    search.mockResolvedValue({
      quotes: [
        { symbol: 'AAPL', longname: 'Apple again' },
        { symbol: 'XETF', shortname: 'Fund', quoteType: 'etf', sector: 'Global' },
        { symbol: 'XCOIN-USD', longname: 'Coin' },
        { symbol: 'XCO', shortname: 'Company' },
        { symbol: 'NONAME' },
        'rubbish',
      ],
    });

    const matches = await searchMarketTickers('aapl');

    expect(matches.map(({ symbol, assetClass, sector }) => [symbol, assetClass, sector])).toEqual([
      ['AAPL', 'Stock', 'Technology'],
      ['XETF', 'ETF', 'Global'],
      ['XCOIN-USD', 'Crypto', 'Cryptocurrency'],
      ['XCO', 'Stock', 'General'],
    ]);
  });

  it.each([
    ['fails', () => Promise.reject(new Error('offline'))],
    ['answers no quotes', () => Promise.resolve({ quotes: 'none' })],
  ])('are left out when the search %s', async (_label, respond) => {
    search.mockImplementation(respond);

    expect((await searchMarketTickers('AAPL')).map((match) => match.symbol)).toEqual(['AAPL']);
  });
});

describe('the last price of an instrument', () => {
  it('comes with the currency it is quoted in, asked for in capitals', async () => {
    quote.mockResolvedValue({ regularMarketPrice: 12.5, currency: 'USD' });

    expect(await fetchLiveQuote('aapl')).toEqual({ price: 12.5, currency: 'USD' });
    expect(quote).toHaveBeenCalledWith('AAPL');
  });

  it.each([
    ['no price', { currency: 'USD' }],
    ['a price of zero', { regularMarketPrice: 0, currency: 'USD' }],
    ['no currency', { regularMarketPrice: 3 }],
    ['nothing', null],
  ])('is none for an answer with %s', async (_label, answer) => {
    quote.mockResolvedValue(answer);

    expect(await fetchLiveQuote('AAPL')).toBeNull();
  });

  it('is none, never an error, when the market cannot be reached', async () => {
    quote.mockRejectedValue(new Error('offline'));

    expect(await fetchLiveQuote('AAPL')).toBeNull();
  });
});
