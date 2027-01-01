const findMany = jest.fn();
const upsert = jest.fn();
jest.mock('../lib/db', () => ({ db: { inflationRate: { findMany: (...args: unknown[]) => findMany(...args), upsert: (...args: unknown[]) => upsert(...args) } } }));

import { syncCountryInflationHistory } from '../infrastructure/worldBankInflationRates';

const lastYear = new Date().getFullYear() - 1;
const answer = (body: unknown, ok = true) => ({ ok, json: async () => body }) as Response;

let fetchSpy: jest.SpyInstance;
beforeEach(() => {
  jest.spyOn(console, 'log').mockImplementation(() => undefined);
  jest.spyOn(console, 'warn').mockImplementation(() => undefined);
  findMany.mockResolvedValue([]);
  upsert.mockResolvedValue(undefined);
  fetchSpy = jest.spyOn(global, 'fetch');
});

describe('the World Bank’s yearly inflation', () => {
  it('answers what is kept, asking nobody, once it reaches last year', async () => {
    findMany.mockResolvedValue(Array.from({ length: 6 }, (_, back) => ({ year: lastYear - back, rate: back })));

    const rates = await syncCountryInflationHistory('Spain');

    expect(rates[lastYear]).toBe(0);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('reads the publisher, rounds to one decimal, keeps each year and skips what has no figure', async () => {
    fetchSpy.mockResolvedValue(answer([{}, [{ date: '2024', value: 2.7714 }, { date: '2025', value: null }, { date: 'soon', value: 1 }]]));

    expect(await syncCountryInflationHistory('Spain')).toEqual({ 2024: 2.8 });

    expect(String(fetchSpy.mock.calls[0][0])).toContain('/country/ESP/');
    expect(upsert).toHaveBeenCalledTimes(1);
    expect(upsert.mock.calls[0][0]).toMatchObject({ create: { country: 'Spain', year: 2024, rate: 2.8 } });
  });

  it('still answers when the database can neither be read nor written', async () => {
    findMany.mockRejectedValue(new Error('no database'));
    upsert.mockRejectedValue(new Error('no database'));
    fetchSpy.mockResolvedValue(answer([{}, [{ date: '2024', value: 3 }]]));

    expect(await syncCountryInflationHistory('Spain')).toEqual({ 2024: 3 });
  });

  it.each([
    ['is unreachable', () => Promise.reject(new TypeError('offline'))],
    ['refuses', () => Promise.resolve(answer([{}, [{ date: '2025', value: 9 }]], false))],
    ['answers something else', () => Promise.resolve(answer({ message: 'nope' }))],
  ])('answers only what is kept when the publisher %s', async (_label, respond) => {
    findMany.mockResolvedValue([{ year: 2020, rate: 1 }]);
    fetchSpy.mockImplementation(respond);

    expect(await syncCountryInflationHistory('Spain')).toEqual({ 2020: 1 });
  });
});
