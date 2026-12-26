import express from 'express';
import request from 'supertest';
import { profileResponse } from '../contracts';
import { generateToken } from '../lib/auth';
import { AesGcmFieldCipher } from '../infrastructure/aesGcmFieldCipher';
import { HmacBillFingerprinter } from '../infrastructure/hmacBillFingerprinter';
import { buildProfileFeature } from '../routes/profileFeature';
import { InMemoryBillingRecordRepository, InMemoryLivingPhaseRepository, InMemoryProfileRepository } from './support/inMemoryRepositories';

function build() {
  const livingPhaseRepository = new InMemoryLivingPhaseRepository();
  let ids = 0;
  const app = express();
  app.use(express.json());
  app.use(
    '/api',
    ...buildProfileFeature({
      cipher: new AesGcmFieldCipher(Buffer.alloc(32, 4)),
      fingerprinter: new HmacBillFingerprinter(Buffer.alloc(32, 4)),
      livingPhaseRepository,
      profileRepository: new InMemoryProfileRepository(),
      billingRecordRepository: new InMemoryBillingRecordRepository(livingPhaseRepository),
      portfolio: { netWorth: async () => ({ amountMinor: 0, currency: 'EUR' }) },
      today: () => '2026-10-31',
      newId: () => `id-${++ids}`,
    })
  );
  return app;
}

const ALICE = { Authorization: `Bearer ${generateToken('alice')}` };
const BOB = { Authorization: `Bearer ${generateToken('bob')}` };
const move = (app: express.Express, body: unknown, headers = ALICE) => request(app).put('/api/profile/home-order').set(headers).send(body as object);
const profileOf = async (app: express.Express, headers = ALICE) => profileResponse.parse((await request(app).get('/api/profile').set(headers)).body);

describe('PUT /api/profile/home-order', () => {
  it('saves the order of Home, which the profile then answers', async () => {
    const app = build();
    expect((await profileOf(app)).homeOrder).toBeNull();

    expect((await move(app, { order: ['HOLDINGS', 'CHART', 'MONTH'] })).status).toBe(204);
    expect((await profileOf(app)).homeOrder).toEqual(['HOLDINGS', 'CHART', 'MONTH']);

    expect((await move(app, { order: null })).status).toBe(204);
    expect((await profileOf(app)).homeOrder).toBeNull();
  });

  it.each([[{}], [{ order: [] }], [{ order: ['CHART', 'CHART'] }], [{ order: ['HERO'] }], [{ order: 'CHART' }], [{ order: ['CHART'], extra: true }]])(
    'rejects %j',
    async (body) => {
      expect((await move(build(), body)).status).toBe(400);
    }
  );

  it('keeps each person’s own order and needs a token', async () => {
    const app = build();
    await move(app, { order: ['CASH'] });

    expect((await profileOf(app, BOB)).homeOrder).toBeNull();
    expect((await request(app).put('/api/profile/home-order').send({ order: ['CASH'] })).status).toBe(401);
  });

  it('is not part of the details form, which refuses it', async () => {
    const app = build();
    const details = { fullName: null, birthYear: null, nationalities: [], taxResidence: null, householdAdults: 1, dependentChildren: 0, employmentStatus: null };

    expect((await request(app).put('/api/profile').set(ALICE).send({ ...details, homeOrder: ['CHART'] })).status).toBe(400);
    expect((await request(app).put('/api/profile').set(ALICE).send(details)).status).toBe(204);
  });
});
