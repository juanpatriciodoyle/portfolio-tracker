import { OecdInflationSource, readingsFromCsv } from '../infrastructure/inflation/oecdInflation';

const HEADER = 'DATAFLOW,REF_AREA,FREQ,METHODOLOGY,MEASURE,UNIT_MEASURE,EXPENDITURE,ADJUSTMENT,TRANSFORMATION,TIME_PERIOD,OBS_VALUE,OBS_STATUS';
const row = (area: string, month: string, value: string) => `OECD.SDD.TPS:FLOW(1.0),${area},M,N,CPI,PA,_T,N,GY,${month},${value},A`;
const table = (...rows: string[]) => [HEADER, ...rows].join('\r\n');

const answering = (old: Response, newer: Response) =>
  jest.fn(async (url: string | URL | Request) => (String(url).includes('COICOP2018') ? newer : old)) as unknown as typeof fetch;

describe('readingsFromCsv', () => {
  it('reads each row as a country, a month and a percentage to one decimal', () => {
    expect(readingsFromCsv(`\uFEFF${table(row('ESP', '2026-11', '4.0412'), row('ARG', '2026-10', '33.13270754589281'))}\n`)).toEqual([
      { country: 'Spain', month: '2026-11', percent: 4 },
      { country: 'Argentina', month: '2026-10', percent: 33.1 },
    ]);
  });

  it('leaves out what is not a whole, sensible reading', () => {
    const text = table(
      row('XXX', '2026-11', '1'),
      row('ESP', '2026', '1'),
      row('ESP', '2026-13', '1'),
      row('ESP', '2026-11', ''),
      row('ESP', '2026-11', 'n/a'),
      'a,short,row',
      row('ESP', '2026-09', '0')
    );

    expect(readingsFromCsv(text)).toEqual([{ country: 'Spain', month: '2026-09', percent: 0 }]);
  });

  it('refuses anything that is not the table asked for', () => {
    expect(() => readingsFromCsv('<html>Service unavailable</html>')).toThrow('not the expected table');
  });
});

describe('OecdInflationSource', () => {
  it('asks both datasets for every country, and lets the newer one win a month', async () => {
    const fetcher = answering(
      new Response(table(row('ESP', '2026-01', '2.9'), row('ESP', '2025-12', '2.9'), row('GBR', '2026-11', '3.6'))),
      new Response(table(row('ESP', '2026-01', '3.1')))
    );

    const published = await new OecdInflationSource(fetcher).since('2025-01');

    expect(published.get('Spain')).toEqual([
      { month: '2025-12', percent: 2.9 },
      { month: '2026-01', percent: 3.1 },
    ]);
    expect(published.get('United Kingdom')).toEqual([{ month: '2026-11', percent: 3.6 }]);
    const urls = (fetcher as unknown as jest.Mock).mock.calls.map(([url]) => String(url));
    expect(urls).toHaveLength(2);
    for (const url of urls) expect(url).toContain('/ESP+DEU+FRA+ITA+GBR+USA+ARG+BRA+JPN.M.N.CPI.PA._T.N.GY?startPeriod=2025-01');
    // Left to Node, the language sent is `*`, which OECD answers with a server error.
    for (const [, init] of (fetcher as unknown as jest.Mock).mock.calls) expect((init as RequestInit).headers).toMatchObject({ 'Accept-Language': 'en' });
  });

  it('takes "nothing for that" from one dataset as nothing', async () => {
    const published = await new OecdInflationSource(answering(new Response('NoResultsFound', { status: 404 }), new Response(table(row('JPN', '2026-11', '2.5'))))).since('2025-01');

    expect([...published.keys()]).toEqual(['Japan']);
  });

  it('fails as a whole when either dataset cannot be read, so half an answer never replaces what is kept', async () => {
    const source = new OecdInflationSource(answering(new Response(table(row('ESP', '2025-12', '2.9'))), new Response('busy', { status: 503 })));

    await expect(source.since('2025-01')).rejects.toThrow('HTTP 503');
  });
});
