// GENERATED FILE: do not edit. Source of truth: apps/api/src/contracts. Run `npm run contracts:sync` at the repo root.
import { z } from 'zod';

/** The countries whose published price figures the app follows, by the name stored for a person, with their ISO codes. */
export const INFLATION_COUNTRIES = {
  Spain: { iso2: 'ES', iso3: 'ESP' },
  Germany: { iso2: 'DE', iso3: 'DEU' },
  France: { iso2: 'FR', iso3: 'FRA' },
  Italy: { iso2: 'IT', iso3: 'ITA' },
  'United Kingdom': { iso2: 'GB', iso3: 'GBR' },
  'United States': { iso2: 'US', iso3: 'USA' },
  Argentina: { iso2: 'AR', iso3: 'ARG' },
  Brazil: { iso2: 'BR', iso3: 'BRA' },
  Japan: { iso2: 'JP', iso3: 'JPN' },
} as const;

export type InflationCountry = keyof typeof INFLATION_COUNTRIES;

export const INFLATION_COUNTRY_NAMES = Object.keys(INFLATION_COUNTRIES) as InflationCountry[];

/** How much consumer prices rose over the twelve months up to `month`, as published. */
export const inflationReadingSchema = z.object({
  percent: z.number().finite(),
  month: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/),
});
export type InflationReading = z.infer<typeof inflationReadingSchema>;

/** The newest reading of every country that has one. */
export const publishedInflationResponse = z.object({
  countries: z.array(inflationReadingSchema.extend({ country: z.string() })),
});
export type PublishedInflationResponse = z.infer<typeof publishedInflationResponse>;

/** What forcing a fresh read answers for one country; null when nothing is published for it. */
export const syncInflationResponse = z.object({ publishedInflation: inflationReadingSchema.nullable() });
