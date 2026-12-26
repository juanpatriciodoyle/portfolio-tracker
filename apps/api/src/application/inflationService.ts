import { INFLATION_COUNTRY_NAMES, type InflationCountry, type InflationReading } from '../contracts/inflation';
import { holdingPeriodInflationPercent, inflationCountryOf, newestReading, ratesToUse, type AnnualInflationRates } from '../domain/inflation';
import type { InflationRates, MonthlyInflationSource, MonthlyInflationStore } from './ports';

const MINUTE_MS = 60_000;
/** The figures come out monthly: a day between reads is plenty. */
const MAX_AGE_MS = 24 * 60 * MINUTE_MS;
/** After a failed read, how long the publisher is left alone. */
const RETRY_AFTER_MS = 15 * MINUTE_MS;
/** The shortest time between two reads that somebody asks for by hand. */
const MIN_BETWEEN_ASKED_MS = MINUTE_MS;
/** Months are only needed for years the yearly series does not have yet. */
const YEARS_OF_MONTHS = 2;
/** Whose figures stand in for a country whose prices are not followed. */
const STAND_IN: InflationCountry = 'Spain';

export interface InflationServiceDeps {
  /** The yearly series, which reaches back as far as anyone's holdings. */
  readonly annualRates: (country: InflationCountry) => Promise<AnnualInflationRates>;
  readonly monthly: MonthlyInflationSource;
  readonly store: MonthlyInflationStore;
  readonly now: () => Date;
  readonly onFailure?: (error: unknown) => void;
}

/**
 * How much prices rose, from what is published: the yearly series for the years it has, the monthly figures for the
 * rest and for "right now". Nothing typed into the code is ever shown as a country's inflation.
 */
export class InflationService implements InflationRates {
  private readonly months = new Map<InflationCountry, readonly InflationReading[]>();
  private readonly annual = new Map<InflationCountry, { readonly at: number; readonly rates: Promise<AnnualInflationRates> }>();
  private fetchedAt = 0;
  private triedAt = 0;
  private failed = false;
  private loading: Promise<void> | null = null;
  private reading: Promise<void> | null = null;

  constructor(private readonly deps: InflationServiceDeps) {}

  async sync(country: string): Promise<void> {
    await Promise.all([this.keepFresh(), this.annualFor(country)]);
  }

  async between(country: string, from: Date, to: Date): Promise<number> {
    await this.keepFresh();
    const months = this.months.get(inflationCountryOf(country) ?? STAND_IN) ?? [];
    return holdingPeriodInflationPercent({ ...ratesToUse(await this.annualFor(country), months), start: from, end: to });
  }

  /** The newest published figure for a country; null when none is known. */
  async latest(country: string): Promise<InflationReading | null> {
    await this.keepFresh();
    const known = inflationCountryOf(country);
    return known && newestReading(this.months.get(known) ?? []);
  }

  /** The newest figure of every country that has one. */
  async published(): Promise<Array<InflationReading & { country: InflationCountry }>> {
    await this.keepFresh();
    return INFLATION_COUNTRY_NAMES.flatMap((country) => {
      const newest = newestReading(this.months.get(country) ?? []);
      return newest ? [{ country, ...newest }] : [];
    });
  }

  /** Reads again now, unless that was just done. */
  async refresh(): Promise<void> {
    await this.load();
    if (this.deps.now().getTime() - this.triedAt >= MIN_BETWEEN_ASKED_MS) await this.read();
    else await this.reading;
  }

  /** Reads again once the figures are a day old: behind the answer while there are older ones to give, before it while there are none. */
  private async keepFresh(): Promise<void> {
    await this.load();
    const now = this.deps.now().getTime();
    if (now - this.fetchedAt < MAX_AGE_MS) return;
    if (this.failed && now - this.triedAt < RETRY_AFTER_MS) return;
    const reading = this.read();
    if (this.months.size === 0) await reading;
  }

  private load(): Promise<void> {
    this.loading ??= this.deps.store.load().then(
      (kept) => {
        for (const { country, months, fetchedAt } of kept) {
          this.months.set(country, months);
          this.fetchedAt = Math.max(this.fetchedAt, fetchedAt.getTime());
        }
      },
      (error: unknown) => {
        this.loading = null;
        this.deps.onFailure?.(error);
      }
    );
    return this.loading;
  }

  private read(): Promise<void> {
    this.reading ??= this.readNow().finally(() => {
      this.reading = null;
    });
    return this.reading;
  }

  private async readNow(): Promise<void> {
    const now = this.deps.now();
    this.triedAt = now.getTime();
    try {
      const published = await this.deps.monthly.since(`${now.getUTCFullYear() - YEARS_OF_MONTHS}-01`);
      if (published.size === 0) throw new Error('The publisher answered with no figures');
      // A country missing from an answer keeps what it had.
      for (const [country, months] of published) this.months.set(country, months);
      this.fetchedAt = now.getTime();
      this.failed = false;
      await this.deps.store.save([...published].map(([country, months]) => ({ country, months, fetchedAt: now })));
    } catch (error) {
      this.failed = true;
      this.deps.onFailure?.(error);
    }
  }

  /** Kept for a day: the yearly series is asked for once per holding otherwise. */
  private annualFor(country: string): Promise<AnnualInflationRates> {
    const known = inflationCountryOf(country) ?? STAND_IN;
    const now = this.deps.now().getTime();
    const kept = this.annual.get(known);
    if (kept && now - kept.at < MAX_AGE_MS) return kept.rates;

    const rates = this.deps.annualRates(known).catch((error: unknown) => {
      this.annual.delete(known);
      this.deps.onFailure?.(error);
      return {};
    });
    this.annual.set(known, { at: now, rates });
    return rates;
  }
}
