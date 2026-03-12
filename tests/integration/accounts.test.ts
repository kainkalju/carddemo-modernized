import request from 'supertest';
import app from '../../src/app';
import { resetDb } from './helpers/truncate';
import { ADMIN_CREDS, USER_CREDS, ACCOUNT_ID } from './helpers/fixtures';

let adminToken: string;
let userToken: string;

beforeEach(async () => {
  await resetDb();
  adminToken = (await request(app).post('/api/auth/login').send(ADMIN_CREDS)).body.token;
  userToken  = (await request(app).post('/api/auth/login').send(USER_CREDS)).body.token;
});

const auth = (token: string) => ({ Authorization: `Bearer ${token}` });

// ── GET /api/accounts/:id ─────────────────────────────────────────────────

describe('GET /api/accounts/:id', () => {
  it('returns 200 with account data for admin', async () => {
    const res = await request(app)
      .get(`/api/accounts/${ACCOUNT_ID}`)
      .set(auth(adminToken));
    expect(res.status).toBe(200);
    expect(res.body.accountId).toBe(ACCOUNT_ID);
    expect(Number(res.body.creditLimit)).toBe(5000);
    expect(res.body.activeStatus).toBe('A');
  });

  it('returns 404 for non-existent account', async () => {
    const res = await request(app)
      .get('/api/accounts/99999999999')
      .set(auth(adminToken));
    expect(res.status).toBe(404);
  });

  it('returns 401 without token', async () => {
    const res = await request(app).get(`/api/accounts/${ACCOUNT_ID}`);
    expect(res.status).toBe(401);
  });
});

// ── GET /api/accounts (list) ──────────────────────────────────────────────

describe('GET /api/accounts', () => {
  it('returns paginated list for admin', async () => {
    const res = await request(app)
      .get('/api/accounts')
      .set(auth(adminToken));
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.data)).toBe(true);
    expect(res.body).toHaveProperty('total');
    expect(res.body.data.length).toBeGreaterThan(0);
  });

  it('returns 403 for regular user', async () => {
    const res = await request(app)
      .get('/api/accounts')
      .set(auth(userToken));
    expect(res.status).toBe(403);
  });
});

// ── PUT /api/accounts/:id ─────────────────────────────────────────────────

describe('PUT /api/accounts/:id', () => {
  it('updates credit limit as admin', async () => {
    const res = await request(app)
      .put(`/api/accounts/${ACCOUNT_ID}`)
      .set(auth(adminToken))
      .send({ creditLimit: '7500.00' });
    expect(res.status).toBe(200);
    expect(Number(res.body.creditLimit)).toBe(7500);
  });

  it('returns 403 for regular user', async () => {
    const res = await request(app)
      .put(`/api/accounts/${ACCOUNT_ID}`)
      .set(auth(userToken))
      .send({ creditLimit: '7500.00' });
    expect(res.status).toBe(403);
  });
});

// ── GET /api/accounts/:id/cards ───────────────────────────────────────────

describe('GET /api/accounts/:id/cards', () => {
  it('returns cards list for admin', async () => {
    const res = await request(app)
      .get(`/api/accounts/${ACCOUNT_ID}/cards`)
      .set(auth(adminToken));
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.data)).toBe(true);
    expect(res.body.data[0].cardNumLast4).toBe('3456');
  });
});

// ── GET /api/accounts/:id/transactions ────────────────────────────────────

describe('GET /api/accounts/:id/transactions', () => {
  it('returns empty list initially', async () => {
    const res = await request(app)
      .get(`/api/accounts/${ACCOUNT_ID}/transactions`)
      .set(auth(adminToken));
    expect(res.status).toBe(200);
    expect(res.body.data).toHaveLength(0);
  });
});
