import { describe, expect, it } from 'vitest';
import { listedSector, regionOf, SECTORS } from '../instrumentFacts';

describe('regionOf: what the symbol says about where', () => {
  it.each([
    ['AAPL', 'Stock', 'North America'],
    ['brk.b', 'Stock', 'North America'],
    ['SHOP.TO', 'Stock', 'North America'],
    ['SAN.MC', 'Stock', 'Spain'],
    ['BMW.DE', 'Stock', 'Europe'],
    ['SONY.T', 'Stock', 'Asia-Pacific'],
    ['PETR4.SA', 'Stock', 'LatAm'],
    ['BTC-USD', 'Crypto', 'Global'],
  ])('%s (%s) is %s', (symbol, assetClass, region) => {
    expect(regionOf(symbol, assetClass)).toBe(region);
  });

  it('says nothing for a fund, an unknown exchange or no symbol', () => {
    expect(regionOf('VUAA.DE', 'ETF')).toBeNull();
    expect(regionOf('SPY', 'ETF')).toBeNull();
    expect(regionOf('ABC.ZZ', 'Stock')).toBeNull();
    expect(regionOf('  ', 'Stock')).toBeNull();
  });
});

describe('listedSector: what is shown is what is saved', () => {
  it('keeps a sector on the list, however it is written, and names its other words', () => {
    expect(listedSector('technology')).toBe('Technology');
    expect(listedSector('Consumer Cyclical')).toBe('Consumer');
    expect(listedSector('Financial Services')).toBe('Financials');
  });

  it('calls anything else Other, and leaves crypto with no sector', () => {
    expect(listedSector('General')).toBe('Other');
    expect(listedSector('Communication Services')).toBe('Other');
    expect(listedSector('Cryptocurrency')).toBe('');
    expect(SECTORS).toContain('Other');
  });
});
