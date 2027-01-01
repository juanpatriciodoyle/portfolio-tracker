import { isCrypto, normalizeAssetClass, sectorOf } from '../domain/assetClasses';

describe('the words asset classes are read by', () => {
  it('reads older words as the class on the list, and an empty one as a stock', () => {
    expect(['equity', 'Fixed Income', 'etf', '', 'Cash', 'Art'].map(normalizeAssetClass)).toEqual(['Stock', 'Bond', 'ETF', 'Stock', 'Cash', 'Art']);
    expect(isCrypto('Cryptocurrency')).toBe(true);
  });

  it('never counts crypto as a sector', () => {
    expect(sectorOf(' Crypto ')).toBe('');
    expect(sectorOf('Energy')).toBe('Energy');
  });
});
