import { INFLATION_COUNTRIES, type InflationCountry } from '../contracts/inflation';
import { db } from '../lib/db';
import { log } from '../lib/logger';

/**
 * Fetches and caches a country's year-by-year inflation from the World Bank. Answers what it has, which may lack the
 * latest years or be empty: what fills them is decided by `ratesToUse`.
 */
export async function syncCountryInflationHistory(country: InflationCountry): Promise<Record<number, number>> {
  const code = INFLATION_COUNTRIES[country].iso3;
  const rateMap: Record<number, number> = {};

  try {
    const cachedRates = await db.inflationRate.findMany({
      where: { country },
    });

    for (const item of cachedRates) {
      rateMap[item.year] = item.rate;
    }

    // If we already have recent data, return cached map
    const currentYear = new Date().getFullYear();
    if (Object.keys(rateMap).length > 5 && rateMap[currentYear - 1] !== undefined) {
      return rateMap;
    }
  } catch (err) {
    // Database might not be initialized or accessible yet in test environment
  }

  try {
    const url = `https://api.worldbank.org/v2/country/${code}/indicator/FP.CPI.TOTL.ZG?format=json&per_page=30`;
    const response = await fetch(url, { signal: AbortSignal.timeout(5000) });

    if (response.ok) {
      const data = await response.json();
      if (Array.isArray(data) && data.length > 1 && Array.isArray(data[1])) {
        for (const item of data[1]) {
          const yr = parseInt(item.date, 10);
          if (!isNaN(yr) && item.value !== null && typeof item.value === 'number') {
            const val = Math.round(item.value * 10) / 10;
            rateMap[yr] = val;

            try {
              await db.inflationRate.upsert({
                where: { country_year: { country, year: yr } },
                update: { rate: val },
                create: { country, year: yr, rate: val },
              });
            } catch {
              // Ignore DB write errors if unmigrated
            }
          }
        }
        log.info('inflation_history_synced', { country, years: Object.keys(rateMap).length });
        return rateMap;
      }
    }
  } catch (err) {
    log.warn('inflation_history_unavailable', { country });
  }

  return rateMap;
}
