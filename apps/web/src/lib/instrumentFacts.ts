import { isCrypto, sectorOf } from './assetClasses';

/** The sectors a person picks from. `Other` takes every industry that is none of the rest. */
export const SECTORS = ['Technology', 'Financials', 'Healthcare', 'Energy', 'Industrials', 'Consumer', 'Other'] as const;
export const REGIONS = ['Spain', 'Europe', 'North America', 'Asia-Pacific', 'LatAm', 'Global'] as const;

export type Region = (typeof REGIONS)[number];

/** The market search's words for an industry that is on the list under another name. */
const SAME_SECTOR: Readonly<Record<string, (typeof SECTORS)[number]>> = {
  'consumer cyclical': 'Consumer',
  'consumer defensive': 'Consumer',
  'consumer discretionary': 'Consumer',
  'consumer staples': 'Consumer',
  'financial services': 'Financials',
};

/**
 * The sector on the list for what the market search says, so what is shown is what is saved. Crypto is no sector (empty),
 * and an industry the list does not have is `Other`.
 */
export function listedSector(searched: string): string {
  if (sectorOf(searched) === '') return '';
  const word = searched.trim().toLowerCase();
  return SECTORS.find((sector) => sector.toLowerCase() === word) ?? SAME_SECTOR[word] ?? 'Other';
}

/** The exchange a symbol's ending names, by where its companies are. */
const REGION_OF_SUFFIX: Readonly<Record<string, Region>> = {
  MC: 'Spain',
  ...regions('Europe', ['L', 'DE', 'F', 'PA', 'AS', 'MI', 'SW', 'BR', 'LS', 'VI', 'HE', 'ST', 'CO', 'OL', 'IR', 'WA', 'PR', 'AT']),
  ...regions('Asia-Pacific', ['T', 'HK', 'SS', 'SZ', 'KS', 'KQ', 'AX', 'NZ', 'SI', 'TW', 'NS', 'BO', 'JK', 'BK']),
  ...regions('LatAm', ['SA', 'BA', 'MX', 'SN', 'CL', 'LM']),
  ...regions('North America', ['TO', 'V']),
};

function regions(region: Region, suffixes: readonly string[]): Record<string, Region> {
  return Object.fromEntries(suffixes.map((suffix) => [suffix, region]));
}

/**
 * Where the instrument is, when its symbol says: null when it does not. A fund is null always: the exchange that lists it
 * says nothing about what it holds. A symbol with no ending is a United States listing.
 */
export function regionOf(symbol: string, assetClass: string): Region | null {
  const word = symbol.trim().toUpperCase();
  if (isCrypto(assetClass)) return 'Global';
  if (word === '' || assetClass === 'ETF') return null;
  const [name, suffix] = word.split('.');
  // "BRK.B" is a class of share, not an exchange.
  if (suffix === undefined || suffix === 'A' || suffix === 'B') return name.length > 0 ? 'North America' : null;
  return REGION_OF_SUFFIX[suffix] ?? null;
}
