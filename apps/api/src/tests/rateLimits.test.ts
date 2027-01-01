import express from 'express';
import type { Server } from 'http';
import request from 'supertest';
import { RATE_LIMITS } from '../application/rateLimits';
import { generateToken } from '../lib/auth';
import { createHealthRouter } from '../routes/health';
import { createApiRateLimits } from '../routes/rateLimit';

const servers: Server[] = [];
afterEach(() => servers.splice(0).forEach((server) => server.close()));

function build() {
  let now = 1_000_000;
  const app = express();
  app.use('/api', createHealthRouter({ checkDatabase: async () => undefined }));
  app.use('/api', createApiRateLimits(() => now));
  app.use('/api', (_req, res) => res.json({}));
  // One server for the whole test: a new one per request, hundreds of times over, can reach another test's on a busy machine.
  const server = app.listen(0, '127.0.0.1');
  servers.push(server);
  return { app: server, advance: (ms: number) => (now += ms) };
}

const bearer = (userId: string) => `Bearer ${generateToken(userId)}`;

async function statuses(app: Server, times: number, method: 'get' | 'post', path: string, userId?: string) {
  const seen: number[] = [];
  for (let i = 0; i < times; i++) {
    const call = request(app)[method](path);
    seen.push((await (userId ? call.set('Authorization', bearer(userId)) : call)).status);
  }
  return seen;
}

describe('request limits', () => {
  it.each([
    ['get', '/api/market/search?q=a', RATE_LIMITS.marketSearch],
    ['post', '/api/user/sync-inflation', RATE_LIMITS.inflationRefresh],
  ] as const)('%s %s allows each person only so many', async (method, path, { limit, windowMs }) => {
    const { app, advance } = build();

    expect(await statuses(app, limit + 1, method, path, 'alice')).toEqual([...Array(limit).fill(200), 429]);
    expect(await statuses(app, 1, method, path, 'bob')).toEqual([200]);
    advance(windowMs);
    expect(await statuses(app, 1, method, path, 'alice')).toEqual([200]);
  });

  it('counts everything together per person, or per address when signed out, and never the health checks', async () => {
    const { app } = build();
    const { limit } = RATE_LIMITS.general;

    await statuses(app, limit, 'get', '/api/anything');
    const refused = await request(app).get('/api/anything');

    expect(refused.status).toBe(429);
    expect(refused.headers['retry-after']).toBe('60');
    expect(refused.body).toEqual({ error: 'Too many requests. Wait a moment and try again.' });
    expect(await statuses(app, 1, 'get', '/api/anything', 'alice')).toEqual([200]);
    expect(await statuses(app, 1, 'get', '/api/health')).toEqual([200]);
    expect(await statuses(app, 1, 'get', '/api/ready')).toEqual([200]);
  });
});
