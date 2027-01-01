import type { Express } from 'express';
import type { Server } from 'http';
import request from 'supertest';

/**
 * The server as `index.ts` composes it, with everything that leaves the process replaced: the database, the timers and
 * the published figures. It is what proves that a route cannot be added without deciding who may call it.
 */

/** The only addresses that answer without a session. A new one is a decision, made here. */
const PUBLIC_ROUTES = [
  'GET /api/health',
  'GET /api/ready',
  'GET /api/config',
  'GET /api/cripticos',
  'POST /api/auth/google',
  'POST /api/auth/passkey/sign-in/options',
  'POST /api/auth/passkey/sign-in/verify',
  'POST /api/auth/demo',
];

/** Every optional setting is blank (which means "not set"), so nothing in a developer's own .env can fill one in. */
const UNSET = Object.fromEntries(
  ['RP_ID', 'ORIGIN', 'GOOGLE_CLIENT_ID', 'ADMIN_EMAILS', 'ALLOWED_EMAILS', 'TRUST_PROXY', 'ALLOW_REGISTRATION', 'ENABLE_DEMO', 'BENCHMARK_REFRESH', 'HCAPTCHA_SECRET', 'HCAPTCHA_SITEKEY', 'CONTACT_EMAIL'].map((name) => [name, ''])
);

const ENV = {
  ...UNSET,
  NODE_ENV: 'test',
  PORT: '3000',
  DATABASE_URL: 'postgresql://nobody@127.0.0.1:1/none',
  JWT_SECRET: 'jest-only-secret',
  USER_HASH_SALT: 'jest-only-salt',
  PROFILE_ENCRYPTION_KEY: Buffer.alloc(32, 7).toString('base64'),
};

interface BootOptions {
  readonly env?: Record<string, string>;
  readonly failing?: boolean;
  readonly sealed?: number;
}

/** Loads a fresh `index.ts` and waits for it to listen and finish its startup work. */
async function boot({ env = {}, failing = false, sealed = 0 }: BootOptions = {}) {
  const before = process.env;
  process.env = { ...ENV, ...env };

  const scheduled: Record<string, { run: () => Promise<unknown> }> = {};
  const stopped: string[] = [];
  const locks: string[] = [];
  const logged: Array<Record<string, unknown>> = [];
  const signals: Record<string, () => void> = {};
  const exits: number[] = [];
  let disconnected = false;
  let app!: Express;
  let server!: Server;
  let started!: () => void;
  const prepared = new Promise<void>((resolve) => (started = resolve));

  const schedule = (name: string) => (job: Record<string, () => Promise<unknown>>) => {
    scheduled[name] = { run: () => (job.run ?? job.sweep).call(job) };
    if (name === 'snapshots') started();
    return () => void stopped.push(name);
  };
  // Every table is empty and every write touches nothing.
  const table = new Proxy({}, { get: (_target, method) => async () => (method === 'findMany' ? [] : method === 'deleteMany' ? { count: 0 } : null) });
  const db = new Proxy(
    {},
    {
      get: (_target, name) => {
        if (name === '$queryRaw') return async () => [1];
        if (name === '$disconnect') return async () => void (disconnected = true);
        return table;
      },
    }
  );

  jest.resetModules();
  jest.doMock('dotenv/config', () => ({}));
  jest.doMock('../lib/db', () => ({ db }));
  jest.doMock('../infrastructure/guestSweepSchedule', () => ({ scheduleGuestSweep: schedule('guestSweep') }));
  jest.doMock('../infrastructure/snapshotSchedule', () => ({ scheduleSnapshots: schedule('snapshots') }));
  jest.doMock('../infrastructure/benchmarks/refreshSchedule', () => ({ scheduleBenchmarkRefresh: schedule('benchmarks') }));
  jest.doMock('../infrastructure/prismaJobLock', () => ({
    PrismaJobLock: class {
      async runExclusive(name: string, job: () => Promise<void>) {
        locks.push(name);
        await job();
      }
    },
  }));
  jest.doMock('../infrastructure/sealExistingReadings', () => ({
    sealExistingReadings: async () => {
      if (failing) throw new TypeError('unsealable');
      return sealed;
    },
  }));
  jest.doMock('../infrastructure/prismaPortfolioDeps', () => ({
    ...jest.requireActual('../infrastructure/prismaPortfolioDeps'),
    createInflationService: () => ({
      sync: async () => {
        if (failing) throw new RangeError('unpublished');
      },
    }),
  }));

  const express = jest.requireActual<typeof import('express')>('express');
  const application = (express as unknown as { application: { listen: (...args: unknown[]) => Server } }).application;
  const listen = application.listen;
  application.listen = function (this: Express, ...args: unknown[]) {
    app = this;
    server = listen.call(this, 0, '127.0.0.1', args[1]);
    return server;
  };
  jest.doMock('express', () => express);

  const write = (line: string) => void logged.push(JSON.parse(line));
  const spies = [
    jest.spyOn(console, 'log').mockImplementation(write),
    jest.spyOn(console, 'warn').mockImplementation(write),
    jest.spyOn(console, 'error').mockImplementation(write),
    jest.spyOn(process, 'on').mockImplementation((signal, handler) => {
      signals[String(signal)] = handler as () => void;
      return process;
    }),
  ];
  const exit = jest.spyOn(process, 'exit').mockImplementation((code) => void exits.push(Number(code)) as never);
  try {
    require('../index');
    await prepared;
  } finally {
    application.listen = listen;
    process.env = before;
  }
  spies[3].mockRestore();

  return { app, server, scheduled, stopped, locks, logged, signals, exits, exit, disconnected: () => disconnected };
}

interface Layer {
  readonly route?: { readonly path: string; readonly methods: Record<string, boolean> };
  readonly handle: { readonly stack?: Layer[] };
  readonly regexp: RegExp & { readonly fast_slash?: boolean };
}

/** Every route the app answers, as "METHOD /api/path". Routers are all mounted on /api. */
function routesOf(app: Express): string[] {
  const found = new Set<string>();
  const walk = (stack: Layer[], depth: number) => {
    for (const layer of stack) {
      if (layer.route) {
        for (const method of Object.keys(layer.route.methods)) found.add(`${method.toUpperCase()} /api${layer.route.path}`);
      } else if (layer.handle.stack) {
        // A router nested under a path of its own would be listed without it: fail rather than walk it wrongly.
        if (depth === 0) expect(String(layer.regexp)).toContain('^\\/api\\/?');
        else expect(layer.regexp.fast_slash).toBe(true);
        walk(layer.handle.stack, depth + 1);
      }
    }
  };
  walk((app as unknown as { _router: { stack: Layer[] } })._router.stack, 0);
  return [...found].sort();
}

const call = (server: Server, route: string) => {
  const [method, path] = route.split(' ');
  return request(server)[method.toLowerCase() as 'get'](path.replace(/:\w+/g, 'x'));
};

const close = (server: Server) => {
  server.closeAllConnections();
  server.close();
};

describe('the composed server', () => {
  let booted: Awaited<ReturnType<typeof boot>>;
  beforeAll(async () => {
    booted = await boot();
  });
  beforeEach(() => {
    jest.spyOn(console, 'log').mockImplementation(() => undefined);
  });
  afterAll(() => close(booted.server));

  it('refuses every route without a session, except the ones listed as public', async () => {
    const routes = routesOf(booted.app);
    const privateRoutes = routes.filter((route) => !PUBLIC_ROUTES.includes(route));

    expect(routes).toEqual(expect.arrayContaining(PUBLIC_ROUTES));
    expect(privateRoutes.length).toBeGreaterThan(30);
    const open: string[] = [];
    for (const route of privateRoutes) {
      const signedOut = await call(booted.server, route);
      const forged = await call(booted.server, route).set('Authorization', 'Bearer not-a-token');
      if (signedOut.status !== 401 || forged.status !== 401) open.push(`${route} ${signedOut.status} ${forged.status}`);
    }
    expect(open).toEqual([]);
  });

  it.each(['/api/docs', '/api/docs/', '/api/openapi.json', '/api/swagger', '/api/api-docs', '/api'])('has nothing at %s', async (path) => {
    const response = await request(booted.server).get(path);

    expect(response.status).toBe(404);
    expect(response.body).toEqual({ error: 'Not found.' });
  });

  it.each(['/docs', '/api-docs', '/swagger.json'])('serves no page outside /api either: %s', async (path) => {
    expect((await request(booted.server).get(path)).status).toBe(404);
  });

  it('answers the health checks and the sign-in screen with protective headers and no framework name', async () => {
    expect((await request(booted.server).get('/api/ready')).body).toEqual({ status: 'ready' });
    const config = await request(booted.server).get('/api/config');

    expect(config.body).toEqual({ demoEnabled: true, captchaSiteKey: null, contactEmail: null });
    expect(config.headers['x-content-type-options']).toBe('nosniff');
    expect(config.headers['strict-transport-security']).toBeDefined();
    expect(config.headers['x-powered-by']).toBeUndefined();
  });

  it('refuses a body over the limit before anything reads it', async () => {
    const response = await request(booted.server).post('/api/auth/google').send({ accessToken: 'x'.repeat(150_000) });

    expect(response.status).toBe(413);
  });

  it('shares one sign-in allowance between Google, passkeys and the demo', async () => {
    const attempt = (path: string) => request(booted.server).post(path).send({});
    let refused = 0;
    // Earlier tests used some of the allowance, so this asks until Google is refused.
    for (let asked = 0; asked <= 20 && refused !== 429; asked += 1) refused = (await attempt('/api/auth/google')).status;

    expect(refused).toBe(429);
    expect((await attempt('/api/auth/passkey/sign-in/verify')).status).toBe(429);
    expect((await attempt('/api/auth/demo')).status).toBe(429);
  });

  it('takes the daily reading and the sweep under a lock, and refreshes the statistics', async () => {
    expect(Object.keys(booted.scheduled).sort()).toEqual(['benchmarks', 'guestSweep', 'snapshots']);
    expect(booted.locks).toContain('seal-readings');

    await booted.scheduled.guestSweep.run();
    await booted.scheduled.snapshots.run();

    expect(booted.locks).toEqual(expect.arrayContaining(['seal-readings', 'guest-sweep']));
    expect(booted.locks).toHaveLength(3);
  });
});

describe('starting and stopping', () => {
  it('has no demo addresses, no background statistics and no public demo when they are switched off', async () => {
    const { server, scheduled, logged } = await boot({ env: { ENABLE_DEMO: 'false', BENCHMARK_REFRESH: 'off', ALLOW_REGISTRATION: 'false' }, sealed: 3 });

    expect((await request(server).post('/api/auth/demo')).status).toBe(404);
    expect((await request(server).get('/api/config')).body.demoEnabled).toBe(false);
    expect(Object.keys(scheduled).sort()).toEqual(['guestSweep', 'snapshots']);
    expect(logged).toEqual(expect.arrayContaining([expect.objectContaining({ event: 'server_started', demo: false, registration: 'closed' })]));
    expect(logged).toEqual(expect.arrayContaining([expect.objectContaining({ event: 'readings_sealed', readings: 3 })]));
    close(server);
  });

  it('keeps serving, and schedules the rest, when a startup task fails', async () => {
    const { server, scheduled, logged } = await boot({ failing: true, env: { HCAPTCHA_SECRET: 's', HCAPTCHA_SITEKEY: 'site' } });

    expect(logged).toEqual(expect.arrayContaining([expect.objectContaining({ event: 'readings_seal_failed', error: 'TypeError' })]));
    expect(logged).toEqual(expect.arrayContaining([expect.objectContaining({ event: 'startup_tasks_failed', error: 'RangeError' })]));
    expect(scheduled.snapshots).toBeDefined();
    expect((await request(server).get('/api/health')).status).toBe(200);
    expect((await request(server).get('/api/config')).body.captchaSiteKey).toBe('site');
    close(server);
  });

  it.each(['SIGTERM', 'SIGINT'])('on %s stops the schedulers, closes the server, lets go of the database and exits cleanly', async (signal) => {
    const booted = await boot();
    const exit = jest.spyOn(process, 'exit').mockImplementation((code) => void booted.exits.push(Number(code)) as never);
    jest.spyOn(console, 'log').mockImplementation(() => undefined);
    const closed = new Promise((resolve) => booted.server.on('close', resolve));

    booted.signals[signal]();
    await closed;
    await new Promise((resolve) => setImmediate(resolve));

    expect(booted.stopped.sort()).toEqual(['benchmarks', 'guestSweep', 'snapshots']);
    expect(booted.disconnected()).toBe(true);
    expect(booted.exits).toEqual([0]);
    exit.mockRestore();
  });

  it('does not start with a setting missing, and says which', async () => {
    const before = process.env;
    process.env = { ...ENV, JWT_SECRET: '' };
    jest.resetModules();
    jest.doMock('dotenv/config', () => ({}));
    const written: string[] = [];
    jest.spyOn(process.stderr, 'write').mockImplementation((text) => (written.push(String(text)), true));
    jest.spyOn(process, 'exit').mockImplementation((code) => {
      throw new Error(`exit ${code}`);
    });

    try {
      expect(() => require('../index')).toThrow('exit 1');
    } finally {
      process.env = before;
    }
    expect(written.join('')).toContain('JWT_SECRET: is required');
  });
});
