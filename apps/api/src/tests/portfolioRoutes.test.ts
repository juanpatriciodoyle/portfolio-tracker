import express from 'express';
import request from 'supertest';
import { generateToken } from '../lib/auth';
import { ResourceNotFoundError } from '../application/errors';
import { AccountLimitError, InsufficientCashError, InsufficientHoldingsError, TransactionRequiredByLaterError } from '../domain/errors';
import { createPortfolioRouter, type PortfolioRouterDeps } from '../routes/portfolio';

const ALICE = 'user-alice';
const BOB = 'user-bob';

function build(overrides: Partial<PortfolioRouterDeps> = {}) {
  const calls: Array<{ action: string; userId: string; input?: unknown }> = [];
  const record = (action: string, result: unknown) => async (userId: string, input?: unknown) => {
    calls.push({ action, userId, input });
    return result;
  };
  const deps: PortfolioRouterDeps = {
    overview: record('overview', { totalValue: 1 }),
    history: record('history', []),
    periodReturn: async (userId, from, to) => {
      calls.push({ action: 'return', userId, input: { from, to } });
      return { gain: 1, percent: 2 };
    },
    listTransactions: async (userId, filter) => {
      calls.push({ action: 'transactions', userId, input: filter });
      return { items: [], page: filter.page, pageSize: filter.pageSize, total: 0 };
    },
    recordTransaction: async (params) => {
      calls.push({ action: 'record', userId: params.userId, input: params });
      return { id: 't1' };
    },
    updateTransaction: async (command) => {
      calls.push({ action: 'updateTransaction', userId: command.userId, input: command });
    },
    deleteTransaction: async (command) => {
      calls.push({ action: 'deleteTransaction', userId: command.userId, input: command });
    },
    updateSettings: async (userId, input) => {
      calls.push({ action: 'updateSettings', userId, input });
      return { country: 'Spain', baseCurrency: 'EUR', annualInflationRate: 3, inflationRateTyped: true, publishedInflation: null };
    },
    syncInflation: async (country) => {
      calls.push({ action: 'sync', userId: '', input: country });
      return { percent: 4.1, month: '2026-11' };
    },
    publishedInflation: async () => [{ country: 'Spain', percent: 4.1, month: '2026-11' }],
    ...overrides,
  };
  const app = express();
  app.use(express.json());
  app.use('/api', createPortfolioRouter(deps));
  app.get('/api/health', (_req, res) => res.json({ status: 'ok' }));
  return { app, calls, deps };
}

const bearer = (userId: string) => `Bearer ${generateToken(userId)}`;

const GUARDED_READS = [
  '/api/portfolio/stats',
  '/api/portfolio/history',
  '/api/portfolio/return?from=2026-01-01&to=2026-02-01',
  '/api/transactions',
];

describe('legacy portfolio routes: who is asking comes from the signed token only', () => {
  it.each(GUARDED_READS)('%s refuses a request without a token', async (path) => {
    const { app, calls } = build();

    const response = await request(app).get(path);

    expect(response.status).toBe(401);
    expect(calls).toEqual([]);
  });

  it.each(GUARDED_READS)('%s refuses a forged token', async (path) => {
    const { app, calls } = build();

    const response = await request(app).get(path).set('Authorization', 'Bearer not-a-token');

    expect(response.status).toBe(401);
    expect(calls).toEqual([]);
  });

  it.each(GUARDED_READS)('%s ignores ?userId= and a token in the URL', async (path) => {
    const { app, calls } = build();

    const spoofed = await request(app).get(`${path}${path.includes('?') ? '&' : '?'}userId=${BOB}`).set('Authorization', bearer(ALICE));
    const tokenInUrl = await request(app).get(`${path}${path.includes('?') ? '&' : '?'}token=${generateToken(ALICE)}`);

    expect(spoofed.status).toBe(200);
    expect(calls.map((call) => call.userId)).toEqual([ALICE]);
    expect(tokenInUrl.status).toBe(401);
  });

  it('never answers with a fallback user when there is no token', async () => {
    const { app, calls } = build();

    await request(app).get('/api/portfolio/stats?userId=');

    expect(calls).toEqual([]);
  });

  it('keeps portfolio answers out of caches', async () => {
    const { app } = build();

    const response = await request(app).get('/api/portfolio/stats').set('Authorization', bearer(ALICE));

    expect(response.headers['cache-control']).toBe('no-store');
  });

  it('leaves unrelated routes alone', async () => {
    const { app } = build();

    expect((await request(app).get('/api/health')).status).toBe(200);
  });
});

describe('recording a transaction', () => {
  const body = { type: 'BOUGHT', symbol: 'aapl', amount: '150.5', quantity: 2, currency: 'USD' };

  it('records it for the token holder, whatever userId the body claims', async () => {
    const { app, calls } = build();

    const response = await request(app).post('/api/transactions').set('Authorization', bearer(ALICE)).send({ ...body, userId: BOB });

    expect(response.status).toBe(201);
    expect(calls).toHaveLength(1);
    expect(calls[0]).toMatchObject({ action: 'record', userId: ALICE, input: { symbol: 'AAPL', amount: 150.5, quantity: 2, currency: 'USD' } });
  });

  it('brings new money by default: a buy is not paid with cash unless it says so', async () => {
    const { app, calls } = build();

    await request(app).post('/api/transactions').set('Authorization', bearer(ALICE)).send(body);
    await request(app).post('/api/transactions').set('Authorization', bearer(ALICE)).send({ ...body, paidWithCash: true });

    expect(calls[0].input).toMatchObject({ paidWithCash: false });
    expect(calls[1].input).toMatchObject({ paidWithCash: true });
  });

  it('refuses it without a token', async () => {
    const { app, calls } = build();

    expect((await request(app).post('/api/transactions').send(body)).status).toBe(401);
    expect(calls).toEqual([]);
  });

  it('rejects a malformed body at the boundary', async () => {
    const { app, calls } = build();

    for (const bad of [{}, { type: 'GIFT', amount: 1 }, { type: 'BOUGHT', amount: 'lots' }, { type: 'BOUGHT', amount: 1, date: 'someday' }, { type: 'BOUGHT', amount: 1, paidWithCash: 'yes' }]) {
      const response = await request(app).post('/api/transactions').set('Authorization', bearer(ALICE)).send(bad);
      expect(response.status).toBe(400);
    }
    expect(calls).toEqual([]);
  });
});

describe('user settings', () => {
  it('updates the token holder, never the userId in the body', async () => {
    const { app, calls } = build();

    const response = await request(app)
      .post('/api/user/config')
      .set('Authorization', bearer(ALICE))
      .send({ country: 'Argentina', annualInflationRate: '3', userId: BOB });

    expect(response.status).toBe(200);
    expect(calls[0]).toMatchObject({ action: 'updateSettings', userId: ALICE, input: { country: 'Argentina', annualInflationRate: 3 } });
  });

  it('takes null as going back to the published figure, not as zero', async () => {
    const { app, calls } = build();

    const response = await request(app).post('/api/user/config').set('Authorization', bearer(ALICE)).send({ annualInflationRate: null });

    expect(response.status).toBe(200);
    expect(calls[0]).toMatchObject({ action: 'updateSettings', input: { annualInflationRate: null } });
  });

  it('lists the newest published figure of each country, to people signed in', async () => {
    const { app } = build();

    expect((await request(app).get('/api/user/inflation')).status).toBe(401);
    const response = await request(app).get('/api/user/inflation').set('Authorization', bearer(ALICE));

    expect(response.body).toEqual({ countries: [{ country: 'Spain', percent: 4.1, month: '2026-11' }] });
  });

  it('only a signed-in user can trigger an inflation sync', async () => {
    const { app, calls } = build();

    expect((await request(app).post('/api/user/sync-inflation').send({ country: 'Spain' })).status).toBe(401);
    expect(calls).toEqual([]);
    const synced = await request(app).post('/api/user/sync-inflation').set('Authorization', bearer(ALICE)).send({ country: 'Spain' });
    expect(synced.status).toBe(200);
    expect(synced.body.publishedInflation).toEqual({ percent: 4.1, month: '2026-11' });
  });
});

describe('POST /api/transactions: selling what is not held', () => {
  it('answers 400 with the units available when the sale is refused', async () => {
    const { app } = build({
      recordTransaction: async () => {
        throw new InsufficientHoldingsError('AAPL', 20, 11);
      },
    });

    const response = await request(app)
      .post('/api/transactions')
      .set('Authorization', bearer(ALICE))
      .send({ type: 'SOLD', symbol: 'aapl', quantity: 20, amount: 100 });

    expect(response.status).toBe(400);
    expect(response.body).toMatchObject({ code: 'INSUFFICIENT_HOLDINGS', availableUnits: 11 });
  });
});

describe('POST /api/transactions: paying with cash that is not there', () => {
  it('answers 400 with the cash available, in cents, when the purchase is refused', async () => {
    const { app } = build({
      recordTransaction: async () => {
        throw new InsufficientCashError('EUR', 1800, 250.5);
      },
    });

    const response = await request(app)
      .post('/api/transactions')
      .set('Authorization', bearer(ALICE))
      .send({ type: 'BOUGHT', symbol: 'aapl', quantity: 10, amount: 1800, paidWithCash: true });

    expect(response.status).toBe(400);
    expect(response.body).toMatchObject({ code: 'INSUFFICIENT_CASH', currency: 'EUR', availableMinor: 25050 });
    expect(typeof response.body.error).toBe('string');
  });
});

describe('correcting and removing a transaction', () => {
  it('corrects it for the token holder, whatever userId the body claims, and answers with no content', async () => {
    const { app, calls } = build();

    const response = await request(app)
      .patch('/api/transactions/t1')
      .set('Authorization', bearer(ALICE))
      .send({ amount: '1200.5', quantity: 12, fee: 0, paidWithCash: true, notes: 'fixed', date: '2026-02-01', userId: BOB, symbol: 'MSFT', type: 'SOLD' });

    expect(response.status).toBe(204);
    expect(calls).toEqual([
      { action: 'updateTransaction', userId: ALICE, input: { userId: ALICE, id: 't1', change: { amount: 1200.5, quantity: 12, fee: 0, paidWithCash: true, notes: 'fixed', date: '2026-02-01' } } },
    ]);
  });

  it('never lets what was traded or its kind be changed through the body', async () => {
    const { app, calls } = build();

    await request(app).patch('/api/transactions/t1').set('Authorization', bearer(ALICE)).send({ fee: 2, symbol: 'MSFT', type: 'SOLD', currency: 'USD' });

    expect(calls[0].input).toEqual({ userId: ALICE, id: 't1', change: { fee: 2 } });
  });

  it('removes it for the token holder only', async () => {
    const { app, calls } = build();

    const response = await request(app).delete('/api/transactions/t1?userId=' + BOB).set('Authorization', bearer(ALICE));

    expect(response.status).toBe(204);
    expect(calls).toEqual([{ action: 'deleteTransaction', userId: ALICE, input: { userId: ALICE, id: 't1' } }]);
  });

  it('refuses both without a token, and with a forged one', async () => {
    const { app, calls } = build();

    expect((await request(app).patch('/api/transactions/t1').send({ fee: 1 })).status).toBe(401);
    expect((await request(app).delete('/api/transactions/t1')).status).toBe(401);
    expect((await request(app).delete('/api/transactions/t1').set('Authorization', 'Bearer not-a-token')).status).toBe(401);
    expect(calls).toEqual([]);
  });

  it('rejects a correction that changes nothing or makes no sense, before it reaches the use case', async () => {
    const { app, calls } = build();

    for (const bad of [{}, { amount: -5 }, { amount: 0 }, { quantity: 0 }, { fee: -1 }, { date: 'someday' }, { paidWithCash: 'yes' }, { amount: 'lots' }]) {
      const response = await request(app).patch('/api/transactions/t1').set('Authorization', bearer(ALICE)).send(bad);
      expect(response.status).toBe(400);
    }
    expect(calls).toEqual([]);
  });

  it('answers 404 when the person has no such transaction', async () => {
    const { app } = build({
      deleteTransaction: async () => {
        throw new ResourceNotFoundError('Transaction');
      },
    });

    const response = await request(app).delete('/api/transactions/nope').set('Authorization', bearer(ALICE));

    expect(response.status).toBe(404);
    expect(response.body).toEqual({ error: 'Transaction not found' });
  });

  it('answers 409 naming the later transaction that depends on this one', async () => {
    const dependent = { id: 't9', type: 'SOLD' as const, symbol: 'AAPL', date: '2026-02-01' };
    const { app } = build({
      deleteTransaction: async () => {
        throw new TransactionRequiredByLaterError(dependent);
      },
    });

    const response = await request(app).delete('/api/transactions/t1').set('Authorization', bearer(ALICE));

    expect(response.status).toBe(409);
    expect(response.body).toMatchObject({ code: 'TRANSACTION_REQUIRED_BY_LATER', dependent });
  });

  it('answers a refused correction the same way a refused record does', async () => {
    const { app } = build({
      updateTransaction: async () => {
        throw new InsufficientHoldingsError('AAPL', 12, 10);
      },
    });

    const response = await request(app).patch('/api/transactions/t1').set('Authorization', bearer(ALICE)).send({ quantity: 12 });

    expect(response.status).toBe(400);
    expect(response.body).toMatchObject({ code: 'INSUFFICIENT_HOLDINGS', availableUnits: 10 });
  });
});

describe('reading with a query', () => {
  const as = (app: express.Express, path: string) => request(app).get(path).set('Authorization', bearer(ALICE));

  it('asks for one page of the transactions, with the defaults filled in', async () => {
    const { app, calls } = build();

    await as(app, '/api/transactions');
    await as(app, '/api/transactions?page=2&pageSize=5&type=SOLD&q=%20tech%20');

    expect(calls.map((call) => call.input)).toEqual([
      { page: 1, pageSize: 20 },
      { page: 2, pageSize: 5, type: 'SOLD', q: 'tech' },
    ]);
  });

  it('refuses a page or a pair of dates that make no sense', async () => {
    const { app, calls } = build();

    for (const path of ['/api/transactions?page=0', '/api/transactions?pageSize=101', '/api/transactions?type=GIFT', '/api/portfolio/return?from=2026-01-01', '/api/portfolio/return?from=2026-02-30&to=2026-03-01']) {
      expect((await as(app, path)).status).toBe(400);
    }
    expect(calls).toEqual([]);
  });

  it('answers the return between two days', async () => {
    const { app, calls } = build();

    const response = await as(app, '/api/portfolio/return?from=2026-01-01&to=2026-02-01');

    expect(response.body).toEqual({ gain: 1, percent: 2 });
    expect(calls[0].input).toEqual({ from: '2026-01-01', to: '2026-02-01' });
  });
});

describe('input the portfolio does not know', () => {
  const post = (app: express.Express, path: string, body: object) => request(app).post(path).set('Authorization', bearer(ALICE)).send(body);

  it('refuses a country or a currency that is not on the list', async () => {
    const { app, calls } = build();

    expect((await post(app, '/api/user/config', { country: 'Narnia' })).status).toBe(400);
    expect((await post(app, '/api/user/config', { baseCurrency: 'XXX' })).status).toBe(400);
    expect((await post(app, '/api/user/sync-inflation', { country: 'Narnia' })).status).toBe(400);
    expect((await post(app, '/api/transactions', { type: 'DEPOSIT', amount: 5, currency: 'ARS' })).status).toBe(400);
    expect(calls).toEqual([]);
  });

  it('refuses a trade of no units, and still counts a deposit or withdrawal as one', async () => {
    const { app, calls } = build();

    expect((await post(app, '/api/transactions', { type: 'BOUGHT', symbol: 'AAPL', quantity: 0, amount: 5 })).status).toBe(400);
    await post(app, '/api/transactions', { type: 'DEPOSIT', quantity: 0, amount: 5 });
    await post(app, '/api/transactions', { type: 'WITHDRAWAL', amount: 5 });

    expect(calls.map((call) => (call.input as { quantity: number }).quantity)).toEqual([1, 1]);
  });

  it('answers 409 with a code once the account is full', async () => {
    const { app } = build({
      recordTransaction: async () => {
        throw new AccountLimitError(5000, 'transactions');
      },
    });

    const response = await post(app, '/api/transactions', { type: 'DEPOSIT', amount: 5 });

    expect(response.status).toBe(409);
    expect(response.body).toEqual({ code: 'ACCOUNT_LIMIT_REACHED', error: 'One account holds at most 5,000 transactions. Delete one you no longer need to add another.' });
  });
});

describe('input that is too much', () => {
  const trade = { type: 'BOUGHT', symbol: 'AAPL', quantity: 1, amount: 5 };
  const send = (app: express.Express, method: 'post' | 'patch', path: string, body: object) => request(app)[method](path).set('Authorization', bearer(ALICE)).send(body);

  it.each<[string, object]>([
    ['a symbol over 40 characters', { symbol: 'A'.repeat(41) }],
    ['a name over 200', { name: 'n'.repeat(201) }],
    ['an asset class over 60', { assetClass: 'c'.repeat(61) }],
    ['a region over 60', { region: 'r'.repeat(61) }],
    ['a sector over 60', { sector: 's'.repeat(61) }],
    ['notes over 2,000', { notes: 'n'.repeat(2001) }],
    ['an amount no account could hold', { amount: 1e15 }],
    ['a negative fee', { fee: -1 }],
  ])('refuses %s when recording', async (_label, change) => {
    const { app, calls } = build();

    expect((await send(app, 'post', '/api/transactions', { ...trade, ...change })).status).toBe(400);
    expect(calls).toEqual([]);
  });

  it.each<[string, object]>([
    ['nothing to change', {}],
    ['notes over 2,000', { notes: 'n'.repeat(2001) }],
    ['an amount of zero', { amount: 0 }],
  ])('refuses %s when correcting', async (_label, body) => {
    const { app, calls } = build();

    expect((await send(app, 'patch', '/api/transactions/t1', body)).status).toBe(400);
    expect(calls).toEqual([]);
  });

  it('gives a page of 100 at most, and searches for 64 characters at most', async () => {
    const { app, calls } = build();
    const list = (query: string) => request(app).get(`/api/transactions?${query}`).set('Authorization', bearer(ALICE));

    expect((await list('pageSize=100')).status).toBe(200);
    expect((await list(`q=${'a'.repeat(64)}`)).status).toBe(200);
    expect((await list(`q=${'a'.repeat(65)}`)).status).toBe(400);
    expect((await list('page=1.5')).status).toBe(400);
    expect(calls).toHaveLength(2);
  });
});
