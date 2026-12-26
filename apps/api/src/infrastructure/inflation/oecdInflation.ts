import type { MonthlyInflationSource } from '../../application/ports';
import { INFLATION_COUNTRIES, INFLATION_COUNTRY_NAMES, type InflationCountry, type InflationReading } from '../../contracts/inflation';

const BASE_URL = 'https://sdmx.oecd.org/public/rest/data/OECD.SDD.TPS';
/**
 * National consumer price indexes. Countries are moving to the 2018 classification one at a time, so both datasets are
 * read; where both have a month, the newer dataset (read last) wins.
 */
const DATASETS = ['DSD_PRICES@DF_PRICES_ALL', 'DSD_PRICES_COICOP2018@DF_PRICES_C2018_ALL'];
/** Monthly, national index, all items, percentage change over twelve months. */
const SERIES = 'M.N.CPI.PA._T.N.GY';
const TIMEOUT_MS = 10_000;
/** A language must be named: Node sends `Accept-Language: *` on its own, which OECD answers with a server error. */
const HEADERS = { Accept: 'application/vnd.sdmx.data+csv; charset=utf-8', 'Accept-Language': 'en' };

const COUNTRY_BY_CODE = new Map<string, InflationCountry>(INFLATION_COUNTRY_NAMES.map((name) => [INFLATION_COUNTRIES[name].iso3, name]));

/**
 * OECD's monthly consumer price figures (CC BY 4.0, no key). One read per dataset covers every country the app follows.
 * The answer is untrusted text: a row that is not a whole, sensible reading is left out.
 */
export class OecdInflationSource implements MonthlyInflationSource {
  constructor(private readonly fetcher: typeof fetch = (...args) => fetch(...args)) {}

  async since(month: string): Promise<ReadonlyMap<InflationCountry, readonly InflationReading[]>> {
    const areas = INFLATION_COUNTRY_NAMES.map((name) => INFLATION_COUNTRIES[name].iso3).join('+');
    const answers = await Promise.all(DATASETS.map((dataset) => this.read(`${BASE_URL},${dataset},1.0/${areas}.${SERIES}?startPeriod=${month}`)));

    const merged = new Map<InflationCountry, Map<string, number>>();
    for (const answer of answers) {
      for (const { country, month: of, percent } of answer) {
        if (!merged.has(country)) merged.set(country, new Map());
        merged.get(country)!.set(of, percent);
      }
    }
    return new Map([...merged].map(([country, months]) => [country, [...months].sort(([a], [b]) => a.localeCompare(b)).map(([of, percent]) => ({ month: of, percent }))]));
  }

  private async read(url: string): Promise<Array<InflationReading & { country: InflationCountry }>> {
    const response = await this.fetcher(url, { headers: HEADERS, signal: AbortSignal.timeout(TIMEOUT_MS) });
    // OECD answers 404 when a dataset has nothing for what was asked, which is not a failure.
    if (response.status === 404) return [];
    if (!response.ok) throw new Error(`OECD answered HTTP ${response.status}`);
    return readingsFromCsv(await response.text());
  }
}

/** The readings in an SDMX-CSV answer. These columns carry no quoted text, so a row is its comma-separated cells. */
export function readingsFromCsv(text: string): Array<InflationReading & { country: InflationCountry }> {
  const [header, ...rows] = text.replace(/^\uFEFF/, '').split(/\r?\n/);
  const columns = header.split(',');
  const at = { area: columns.indexOf('REF_AREA'), month: columns.indexOf('TIME_PERIOD'), value: columns.indexOf('OBS_VALUE') };
  if (Object.values(at).some((index) => index < 0)) throw new Error('OECD answered something that is not the expected table');

  return rows.flatMap((row) => {
    const cells = row.split(',');
    const country = cells.length === columns.length ? COUNTRY_BY_CODE.get(cells[at.area]) : undefined;
    if (!country || !/^\d{4}-(0[1-9]|1[0-2])$/.test(cells[at.month]) || cells[at.value].trim() === '') return [];
    const percent = Number(cells[at.value]);
    return Number.isFinite(percent) ? [{ country, month: cells[at.month], percent: Math.round(percent * 10) / 10 }] : [];
  });
}
