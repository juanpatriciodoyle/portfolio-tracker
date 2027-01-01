/** Every clue here is invented: no site's clue is ever written into the repository. */
import express from 'express';
import request from 'supertest';
import { CripticoService, RECHECK_MS } from '../application/cripticoService';
import type { CripticoSource } from '../application/ports';
import { cripticoResponseSchema, type Criptico } from '../contracts/criptico';
import { CripticoArSource } from '../infrastructure/cripticos/cripticoAr';
import { CripticoComArSource } from '../infrastructure/cripticos/cripticoComAr';
import { CripticoOrgSource } from '../infrastructure/cripticos/cripticoOrg';
import { partsOf, plain, withoutCount } from '../infrastructure/cripticos/page';
import { createCripticoRouter } from '../routes/cripticos';
import { SlidingWindowRateLimiter } from '../application/limits';

const clue = (day: string, site = 'criptico.ar'): Criptico => ({
  id: `${site}:${day}`,
  day,
  parts: [{ text: 'Una pista inventada', role: '' }],
  answer: 'PRUEBA',
  explanation: null,
  author: null,
  site: { name: site, url: `https://${site}/` },
});

/** A source that answers with `clues`, or fails; `calls` counts how often it was asked. */
function source(name: string, clues: Criptico[] | Error) {
  const asked = { calls: 0 };
  const fake: CripticoSource = {
    name,
    recent: async () => {
      asked.calls += 1;
      if (clues instanceof Error) throw clues;
      return clues;
    },
  };
  return { ...fake, asked };
}

/** Noon in Buenos Aires. */
const noon = (day: string) => new Date(`${day}T15:00:00Z`);

describe('the day’s clue', () => {
  it('asks one site at a time and stops at the first that answers', async () => {
    const down = source('a', new Error('down'));
    const empty = source('b', []);
    const good = source('c', [clue('2026-12-26', 'criptico.org')]);
    const unused = source('d', [clue('2026-12-26')]);
    const unread: string[] = [];
    const service = new CripticoService([down, empty, good, unused], () => noon('2026-12-26'), (name) => unread.push(name));

    expect((await service.next(new Set()))?.id).toBe('criptico.org:2026-12-26');
    expect([down, empty, good, unused].map((each) => each.asked.calls)).toEqual([1, 1, 1, 0]);
    expect(unread).toEqual(['a']);
  });

  it('keeps the answer for the day, and gives it to everyone', async () => {
    const good = source('a', [clue('2026-12-26'), clue('2026-12-25')]);
    let now = noon('2026-12-26');
    const service = new CripticoService([good], () => now);
    const all = await Promise.all([1, 2, 3].map(() => service.next(new Set())));

    expect(all.map((each) => each?.day)).toEqual(['2026-12-26', '2026-12-26', '2026-12-26']);
    expect(good.asked.calls).toBe(1);
    now = new Date(now.getTime() + 5 * RECHECK_MS);
    await service.next(new Set());
    expect(good.asked.calls).toBe(1);
    // A new day in Buenos Aires: asked again.
    now = noon('2026-12-27');
    await service.next(new Set());
    expect(good.asked.calls).toBe(2);
  });

  it('looks for today’s again at most once an hour when it is not out yet', async () => {
    const late = source('a', [clue('2026-12-25')]);
    let now = noon('2026-12-26');
    const service = new CripticoService([late], () => now);
    await service.next(new Set());
    now = new Date(now.getTime() + RECHECK_MS - 1);
    await service.next(new Set());
    expect(late.asked.calls).toBe(1);
    now = new Date(now.getTime() + 1);
    await service.next(new Set());
    expect(late.asked.calls).toBe(2);
  });

  it('gives an earlier day’s to one who solved today’s, and nothing once all are done', async () => {
    const service = new CripticoService([source('a', [clue('2026-12-26'), clue('2026-12-25')])], () => noon('2026-12-26'));
    expect((await service.next(new Set(['criptico.ar:2026-12-26'])))?.day).toBe('2026-12-25');
    expect(await service.next(new Set(['criptico.ar:2026-12-26', 'criptico.ar:2026-12-25']))).toBeNull();
  });

  it('falls back on what it had when nobody answers', async () => {
    let fails = false;
    const flaky: CripticoSource = {
      name: 'a',
      recent: async () => {
        if (fails) throw new Error('down');
        return [clue('2026-12-25')];
      },
    };
    let now = noon('2026-12-25');
    const service = new CripticoService([flaky], () => now);
    await service.next(new Set());
    fails = true;
    now = noon('2026-12-26');
    expect((await service.next(new Set()))?.day).toBe('2026-12-25');
    await expect(new CripticoService([flaky], () => now).next(new Set())).resolves.toBeNull();
  });
});

/** A fetch that answers every address with the same body, and records what was asked. */
function answering(body: string, status = 200) {
  const asked: { url: string; agent: string | undefined }[] = [];
  const fetchFn = (async (url: string, init?: RequestInit) => {
    asked.push({ url, agent: (init?.headers as Record<string, string>)['User-Agent'] });
    return new Response(body, { status });
  }) as unknown as typeof fetch;
  return { fetchFn, asked };
}

describe('the readers', () => {
  const entry = (date: string, display: string) => ({ id: 1, date, display, answer: 'c2VjcmV0', segments: [['Ave ', 'def'], ['', ''], ['revuelta', 'ind']], breakdown: 'Porque sí &amp; porque no', credit: 'Ana' });

  it('criptico.ar: newest first, one a day, none ahead of today, and nothing that does not fit', async () => {
    const list = [
      entry('2026-12-24', 'ÑANDÚ'),
      entry('2026-12-25', 'MAÑANA'),
      entry('2026-12-25', 'OTRA'),
      entry('2026-12-27', 'FUTURO'),
      { date: '2026-12-23', display: '123', segments: [['x', 'def']] },
      { date: 'soon', display: 'X', segments: [] },
      7,
    ];
    const { fetchFn, asked } = answering(JSON.stringify(list));
    const clues = await new CripticoArSource(fetchFn).recent('2026-12-26');

    expect(clues.map((each) => [each.id, each.answer])).toEqual([
      ['criptico.ar:2026-12-25', 'MAÑANA'],
      ['criptico.ar:2026-12-24', 'ÑANDU'],
    ]);
    expect(clues[0]).toMatchObject({ parts: [{ text: 'Ave ', role: 'def' }, { text: 'revuelta', role: 'ind' }], explanation: 'Porque sí & porque no', author: 'Ana' });
    expect(asked).toEqual([{ url: 'https://criptico.ar/puzzles.json', agent: 'cripticos-reader/1.0' }]);
  });

  /** Two a day from the 1st, two batches on the 3rd. */
  const script = (extra = '') => {
    const list = Array.from({ length: 12 }, (_, index) => ({ pista: `Pista ${index} <b>de</b> prueba (4)`, respuesta: 'sola', definicion: `Pista ${index}`, indicador: 'no está', material: 'prueba' }));
    return `window.INICIO="2026-12-01";window.CRIPTICOS_POR_DIA=2;window.NOCHE_DOBLE="2026-12-03";window.CRIPTICOS=${JSON.stringify(list)};${extra}`;
  };

  it('criptico.com.ar: releases by its own rule, the double night counting as one day, and runs nothing', async () => {
    const { fetchFn } = answering(script('throw new Error("never run")'));
    const reader = new CripticoComArSource(fetchFn);

    // The 4th is the fifth batch: the third day took two.
    const clues = await reader.recent('2026-12-04');
    expect(clues.map((each) => each.day)).toEqual(['2026-12-04', '2026-12-03', '2026-12-02', '2026-12-01']);
    expect(clues.map((each) => each.parts[0]!.text)).toEqual(['Pista 8', 'Pista 4', 'Pista 2', 'Pista 0']);
    expect(clues[0]).toMatchObject({
      answer: 'SOLA',
      parts: [
        { text: 'Pista 8', role: 'def' },
        { text: ' de ', role: '' },
        { text: 'prueba', role: 'fod' },
      ],
    });
    await expect(reader.recent('2026-11-30')).resolves.toEqual([]);
    // Long after the list ends, its last batch stays the newest.
    expect((await reader.recent('2027-03-01'))[0]!.day).toBe('2026-12-05');
  });

  it('criptico.org: reads the clue on the page and its answer, unless it is dated ahead', async () => {
    const page = `<h2 class="clue">Ave revuelta en la cama (5)</h2><script type="application/json" id="game-data">{"date":"2026-12-10","answer":"ñandu","definition":"Ave","indicator":"revuelta","fodder":"en la cama","breakdown":"Así"}</script>`;
    const { fetchFn } = answering(page);
    const [found] = await new CripticoOrgSource(fetchFn).recent('2026-12-26');

    expect(found).toMatchObject({ id: 'criptico.org:2026-12-10', answer: 'ÑANDU', explanation: 'Así' });
    expect(found!.parts.map((part) => part.role)).toEqual(['def', '', 'ind', '', 'fod']);
    await expect(new CripticoOrgSource(fetchFn).recent('2026-12-09')).resolves.toEqual([]);
  });

  it.each([
    ['a site in trouble', '', 500],
    ['a page without a clue', '<html></html>', 200],
    ['far too much', 'x'.repeat(2_000_001), 200],
  ])('refuses %s', async (_name, body, status) => {
    const { fetchFn } = answering(body, status);
    for (const reader of [new CripticoArSource(fetchFn), new CripticoComArSource(fetchFn), new CripticoOrgSource(fetchFn)]) {
      await expect(reader.recent('2026-12-26')).rejects.toThrow();
    }
  });

  it('gives a site four seconds and no more', async () => {
    const never = ((_url: string, init?: RequestInit) => new Promise((_resolve, reject) => init!.signal!.addEventListener('abort', () => reject(new Error('timed out'))))) as unknown as typeof fetch;
    await expect(new CripticoArSource(never, 20).recent('2026-12-26')).rejects.toThrow('timed out');
  });

  it('makes outside text plain', () => {
    expect(plain('  <i>Uno</i>&nbsp;&amp;&#233; \n\u0007 dos ')).toBe('Uno &é dos');
    expect(withoutCount('Algo así (3, 4).')).toBe('Algo así');
    expect(partsOf('Canción de cuna', [{ role: 'def', text: 'cancion' }, { role: 'ind', text: 'ción de' }])).toEqual([
      { text: 'Canción', role: 'def' },
      { text: ' de cuna', role: '' },
    ]);
  });
});

describe('GET /api/cripticos', () => {
  const build = (limit: number) => {
    const app = express();
    const service = new CripticoService([source('a', [clue('2026-12-26'), clue('2026-12-25')])], () => noon('2026-12-26'));
    app.use('/api', createCripticoRouter(service, new SlidingWindowRateLimiter({ limit, windowMs: 60_000, now: () => 0 })));
    return app;
  };
  const app = build(100);

  it('gives the newest clue not already solved, or none', async () => {
    const first = await request(app).get('/api/cripticos');
    expect(cripticoResponseSchema.parse(first.body).criptico?.day).toBe('2026-12-26');
    const next = await request(app).get('/api/cripticos?done=criptico.ar:2026-12-26');
    expect(cripticoResponseSchema.parse(next.body).criptico?.day).toBe('2026-12-25');
    const none = await request(app).get('/api/cripticos?done=criptico.ar:2026-12-26,criptico.ar:2026-12-25');
    expect(cripticoResponseSchema.parse(none.body).criptico).toBeNull();
  });

  it('limits how often one address may ask', async () => {
    const limited = build(2);
    expect((await request(limited).get('/api/cripticos')).status).toBe(200);
    expect((await request(limited).get('/api/cripticos')).status).toBe(200);
    const third = await request(limited).get('/api/cripticos');
    expect(third.status).toBe(429);
    expect(third.headers['retry-after']).toBe('60');
  });

  it('refuses a list it cannot read', async () => {
    expect((await request(app).get(`/api/cripticos?done=${'x'.repeat(2000)}`)).status).toBe(400);
    expect((await request(app).get('/api/cripticos?done=a&done=b')).status).toBe(400);
  });
});
