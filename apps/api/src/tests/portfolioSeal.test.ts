import { z } from 'zod';
import { PortfolioSeal, SEALED_POSITION, SEALED_TRANSACTION } from '../infrastructure/portfolioSeal';

const seal = PortfolioSeal.fromKey(Buffer.alloc(32, 7).toString('base64'));
const otherKey = PortfolioSeal.fromKey(Buffer.alloc(32, 8).toString('base64'));
const position = { symbol: 'AAPL', name: 'Apple', assetClass: 'Stock', region: 'North America', sector: 'Technology', quantity: 10, investedAmount: 1800 };
const row = (payload: string) => ({ id: 'row-1', userId: 'user-1', payload });

describe('sealing portfolio rows', () => {
  it('leaves nothing readable, and gives the row back as it was without its payload', () => {
    const payload = seal.seal(SEALED_POSITION, { ...position, id: 'ignored', userId: 'ignored' }, 'row-1', 'user-1');

    expect(payload).toMatch(/^v1:/);
    expect(payload).not.toContain('AAPL');
    expect(payload).not.toContain('1800');
    expect(seal.open(SEALED_POSITION, row(payload), 'user-1')).toEqual({ id: 'row-1', userId: 'user-1', ...position });
  });

  it('opens a payload only with the key, and only for the row and the person it was written for', () => {
    const payload = seal.seal(SEALED_POSITION, position, 'row-1', 'user-1');

    expect(() => otherKey.open(SEALED_POSITION, row(payload), 'user-1')).toThrow();
    expect(() => seal.open(SEALED_POSITION, { ...row(payload), id: 'row-2' }, 'user-1')).toThrow();
    expect(() => seal.open(SEALED_POSITION, row(payload), 'user-2')).toThrow();
  });

  it('fills what was left out with the values a row has always had by default', () => {
    const payload = seal.seal(SEALED_TRANSACTION, { symbol: 'CASH', amount: 5, totalAmount: 5 }, 'row-1', 'user-1');

    expect(seal.open(SEALED_TRANSACTION, row(payload), 'user-1')).toMatchObject({ name: null, notes: null, assetClass: 'Stock', region: 'Europe', sector: 'Technology', quantity: 1, fee: 0, paidWithCash: false, currency: 'EUR' });
  });

  it('seals a day’s reading as one string, and leaves a gap rather than guess at one it cannot open', () => {
    const schema = z.object({ totalValue: z.number() });
    const stored = seal.sealReading({ totalValue: 1234.5 }, '2026-03-10', 'user-1');

    expect(stored).not.toContain('1234');
    expect(seal.openReading(schema, stored, '2026-03-10', 'user-1')).toEqual({ totalValue: 1234.5 });
    expect(seal.openReading(schema, stored, '2026-03-11', 'user-1')).toBeNull();
    expect(otherKey.openReading(schema, stored, '2026-03-10', 'user-1')).toBeNull();
    // Readings taken before sealing are still read
    expect(seal.openReading(schema, { totalValue: 7 }, '2026-03-10', 'user-1')).toEqual({ totalValue: 7 });
  });
});
