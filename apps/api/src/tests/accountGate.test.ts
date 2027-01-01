import express from 'express';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import { generateToken } from '../lib/auth';
import { accountGate } from '../routes/accountGate';
import { guestGate } from '../routes/guestGate';
import { requireUser } from '../routes/http';

function build(mayKeepSession: (userId: string) => Promise<boolean>) {
  const asked: string[] = [];
  const app = express();
  app.use('/api', accountGate(async (userId) => (asked.push(userId), mayKeepSession(userId))));
  app.get('/api/anything', (_req, res) => void res.json({ ok: true }));
  return { app, asked };
}

const bearer = (userId: string, claims: { guest?: boolean; admin?: boolean } = {}) => `Bearer ${generateToken(userId, claims)}`;

describe('the account gate', () => {
  it('lets a session that is still good through', async () => {
    const { app, asked } = build(async () => true);

    expect((await request(app).get('/api/anything').set('Authorization', bearer('user-1'))).status).toBe(200);
    expect(asked).toEqual(['user-1']);
  });

  it('shares one reading of the token with the guest gate and the route', async () => {
    const app = express();
    app.use('/api', guestGate(async () => true), accountGate(async () => true));
    app.get('/api/anything', requireUser, (_req, res) => void res.json({ ok: true }));
    const authorization = bearer('user-1');
    const verify = jest.spyOn(jwt, 'verify');

    expect((await request(app).get('/api/anything').set('Authorization', authorization)).status).toBe(200);
    expect(verify).toHaveBeenCalledTimes(1);
    verify.mockRestore();
  });

  it('answers 401 SESSION_REVOKED once the account is gone or off the list, however long the token still had', async () => {
    const { app } = build(async () => false);

    const response = await request(app).get('/api/anything').set('Authorization', bearer('user-1'));

    expect(response.status).toBe(401);
    expect(response.body).toMatchObject({ code: 'SESSION_REVOKED' });
  });

  it('does not ask about demo guests, nor about requests without a session', async () => {
    const { app, asked } = build(async () => false);

    expect((await request(app).get('/api/anything').set('Authorization', bearer('guest-1', { guest: true }))).status).toBe(200);
    expect((await request(app).get('/api/anything')).status).toBe(200);
    expect((await request(app).get('/api/anything').set('Authorization', 'Bearer not-a-token')).status).toBe(200);
    expect(asked).toEqual([]);
  });

  it('hands a failure of the check to the error handler instead of letting the request through', async () => {
    const { app } = build(async () => {
      throw new Error('db down');
    });

    expect((await request(app).get('/api/anything').set('Authorization', bearer('user-1'))).status).toBe(500);
  });
});
