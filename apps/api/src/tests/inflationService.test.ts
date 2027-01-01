import { InflationService, type InflationServiceDeps } from '../application/inflationService';
import type { StoredMonthlyInflation } from '../application/ports';
import type { InflationCountry, InflationReading } from '../contracts/inflation';

const HOUR = 3_600_000;
const START = Date.UTC(2026, 11, 26, 12);
const utc = (year: number, month: number, day = 1) => new Date(Date.UTC(year, month - 1, day));

const published = (spain: InflationReading[]) => new Map<InflationCountry, InflationReading[]>([['Spain', spain]]);
const NOVEMBER = [{ month: '2026-11', percent: 4 }];

function build(overrides: Partial<InflationServiceDeps> = {}, kept: StoredMonthlyInflation[] = []) {
  const clock = { now: START };
  const since = jest.fn(async () => published(NOVEMBER));
  const save = jest.fn(async () => undefined);
  const annualRates = jest.fn(async () => ({ 2025: 2.7 }) as Record<number, number>);
  const onFailure = jest.fn();
  const service = new InflationService({
    annualRates,
    monthly: { since },
    store: { load: async () => kept, save },
    now: () => new Date(clock.now),
    onFailure,
    ...overrides,
  });
  return { service, since, save, annualRates, onFailure, clock };
}

const keptSince = (hoursAgo: number, months: InflationReading[]): StoredMonthlyInflation[] => [{ country: 'Spain', months, fetchedAt: new Date(START - hoursAgo * HOUR) }];
const settle = () => new Promise((resolve) => setImmediate(resolve));

describe('InflationService', () => {
  it('waits for the first read, keeps it, and asks for the months of the last two years', async () => {
    const { service, since, save } = build();

    await expect(service.latest('Spain')).resolves.toEqual({ month: '2026-11', percent: 4 });
    expect(since).toHaveBeenCalledWith('2024-01');
    expect(save).toHaveBeenCalledWith([{ country: 'Spain', months: NOVEMBER, fetchedAt: new Date(START) }]);
  });

  it('gives what it kept without reading again within a day', async () => {
    const { service, since } = build({}, keptSince(23, [{ month: '2026-10', percent: 4.9 }]));

    await expect(service.latest('Spain')).resolves.toEqual({ month: '2026-10', percent: 4.9 });
    expect(since).not.toHaveBeenCalled();
  });

  it('gives the older figure at once and reads behind it once it is a day old', async () => {
    let arrive: () => void = () => undefined;
    const since = jest.fn(() => new Promise<Map<InflationCountry, InflationReading[]>>((resolve) => (arrive = () => resolve(published(NOVEMBER)))));
    const { service } = build({ monthly: { since } }, keptSince(25, [{ month: '2026-10', percent: 4.9 }]));

    await expect(service.latest('Spain')).resolves.toEqual({ month: '2026-10', percent: 4.9 });
    arrive();
    await settle();

    await expect(service.latest('Spain')).resolves.toEqual({ month: '2026-11', percent: 4 });
    expect(since).toHaveBeenCalledTimes(1);
  });

  it('leaves the publisher alone for a while after a failure, then tries again', async () => {
    const since = jest.fn(async (): Promise<Map<InflationCountry, InflationReading[]>> => {
      throw new Error('down');
    });
    const { service, onFailure, clock } = build({ monthly: { since } });

    await expect(service.latest('Spain')).resolves.toBeNull();
    clock.now += 14 * 60_000;
    await service.latest('Spain');
    expect(since).toHaveBeenCalledTimes(1);
    expect(onFailure).toHaveBeenCalledTimes(1);

    clock.now += 2 * 60_000;
    await service.latest('Spain');
    expect(since).toHaveBeenCalledTimes(2);
  });

  it('counts an answer with no figures as a failure and keeps what it had', async () => {
    const { service, onFailure } = build({ monthly: { since: async () => new Map() } }, keptSince(25, NOVEMBER));

    await service.latest('Spain');
    await settle();

    expect(onFailure).toHaveBeenCalledTimes(1);
    await expect(service.latest('Spain')).resolves.toEqual({ month: '2026-11', percent: 4 });
  });

  it('reads again when asked, but not twice within a minute', async () => {
    const { service, since, clock } = build({}, keptSince(1, NOVEMBER));

    await service.refresh();
    await service.refresh();
    expect(since).toHaveBeenCalledTimes(1);

    clock.now += 61_000;
    await service.refresh();
    expect(since).toHaveBeenCalledTimes(2);
  });

  it('knows no figure for a country whose prices are not followed, and lists only those it has', async () => {
    const { service } = build();

    await expect(service.latest('Custom')).resolves.toBeNull();
    await expect(service.published()).resolves.toEqual([{ country: 'Spain', month: '2026-11', percent: 4 }]);
  });

  it('works out a holding period from the yearly series and, past it, the months', async () => {
    const { service } = build({}, keptSince(1, [{ month: '2026-01', percent: 3 }, { month: '2026-11', percent: 5 }]));

    // 2025: all twelve months at 2.7; 2026: January to June (6 months) at the average of its months, 4.
    await expect(service.between('Spain', utc(2025, 1, 1), utc(2026, 6, 30))).resolves.toBe(4.8);
  });

  it('asks for a yearly series once a day however many holdings there are, under the country the name stands for', async () => {
    const { service, annualRates, clock } = build();

    await service.between('Germany / Eurozone', utc(2025, 1), utc(2025, 6));
    await service.between('Germany', utc(2024, 1), utc(2025, 6));
    expect(annualRates.mock.calls).toEqual([['Germany']]);

    clock.now += 25 * HOUR;
    await service.between('Germany', utc(2025, 1), utc(2025, 6));
    expect(annualRates).toHaveBeenCalledTimes(2);
  });

  it('still answers when what it kept cannot be loaded', async () => {
    const onFailure = jest.fn();
    const { service } = build({ store: { load: async () => Promise.reject(new Error('no database')), save: async () => undefined }, onFailure });

    await expect(service.latest('Spain')).resolves.toEqual({ month: '2026-11', percent: 4 });
    expect(onFailure).toHaveBeenCalled();
  });
});

describe('InflationService and the yearly series', () => {
  it('reads both series when it is synced', async () => {
    const { service, since, annualRates } = build();

    await service.sync('Spain');

    expect(since).toHaveBeenCalledTimes(1);
    expect(annualRates).toHaveBeenCalledWith('Spain');
  });

  it('carries on without a yearly series that cannot be read, and asks for it again next time', async () => {
    const annualRates = jest.fn(async (): Promise<Record<number, number>> => Promise.reject(new TypeError('offline')));
    const { service, onFailure } = build({ annualRates });

    await service.sync('Spain');
    await service.sync('Spain');

    expect(annualRates).toHaveBeenCalledTimes(2);
    expect(onFailure).toHaveBeenCalledWith(expect.any(TypeError));
  });
});
