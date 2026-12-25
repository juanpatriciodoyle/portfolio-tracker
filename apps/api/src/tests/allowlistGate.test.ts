import express from 'express';
import request from 'supertest';
import { generateToken } from '../lib/auth';
import { allowlistGate } from '../routes/allowlistGate';

function build(mayKeepSession: (userId: string) => Promise<boolean>) {
  const asked: string[] = [];
  const app = express();
  app.use('/api', allowlistGate(async (userId) => (asked.push(userId), mayKeepSession(userId))));
  app.get('/api/anything', (_req, res) => void res.json({ ok: true }));
  return { app, asked };
}

const bearer = (userId: string, claims: { guest?: boolean; admin?: boolean } = {}) => `Bearer ${generateToken(userId, claims)}`;

describe('the guest list gate', () => {
  it('lets the session of someone on the list through', async () => {
    const { app, asked } = build(async () => true);

    expect((await request(app).get('/api/anything').set('Authorization', bearer('user-1'))).status).toBe(200);
    expect(asked).toEqual(['user-1']);
  });

  it('answers 401 SESSION_REVOKED once they are off the list, however long the token still had', async () => {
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
