import request from 'supertest';
import app from '../../src/app';
import { resetDb } from './helpers/truncate';
import { ADMIN_CREDS, USER_CREDS, CARD_HASH } from './helpers/fixtures';

let adminToken: string;
let userToken: string;

beforeEach(async () => {
  await resetDb();
  adminToken = (await request(app).post('/api/auth/login').send(ADMIN_CREDS)).body.token;
  userToken  = (await request(app).post('/api/auth/login').send(USER_CREDS)).body.token;
});

const auth = (token: string) => ({ Authorization: `Bearer ${token}` });

// ── GET /api/cards/:hash ──────────────────────────────────────────────────

describe('GET /api/cards/:hash', () => {
  it('returns card data for admin', async () => {
    const res = await request(app)
      .get(`/api/cards/${CARD_HASH}`)
      .set(auth(adminToken));
    expect(res.status).toBe(200);
    expect(res.body.cardNumLast4).toBe('3456');
    expect(res.body.embossedName).toBe('JOHN DOE');
    expect(res.body.activeStatus).toBe('A');
    // Full card number must NEVER appear in the response
    expect(JSON.stringify(res.body)).not.toContain('1234567890123456');
  });

  it('returns 404 for unknown card hash', async () => {
    const res = await request(app)
      .get('/api/cards/0'.repeat(64))
      .set(auth(adminToken));
    expect(res.status).toBe(404);
  });

  it('returns 401 without token', async () => {
    const res = await request(app).get(`/api/cards/${CARD_HASH}`);
    expect(res.status).toBe(401);
  });
});

// ── PUT /api/cards/:hash ──────────────────────────────────────────────────

describe('PUT /api/cards/:hash', () => {
  it('deactivates a card as admin', async () => {
    const res = await request(app)
      .put(`/api/cards/${CARD_HASH}`)
      .set(auth(adminToken))
      .send({ activeStatus: 'I' });
    expect(res.status).toBe(200);
    expect(res.body.activeStatus).toBe('I');
  });

  it('returns 403 for regular user', async () => {
    const res = await request(app)
      .put(`/api/cards/${CARD_HASH}`)
      .set(auth(userToken))
      .send({ activeStatus: 'I' });
    expect(res.status).toBe(403);
  });
});
