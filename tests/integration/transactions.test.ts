import request from 'supertest';
import app from '../../src/app';
import { resetDb } from './helpers/truncate';
import { ADMIN_CREDS, CARD_HASH, ACCOUNT_ID } from './helpers/fixtures';
import pool from '../../src/db/pool';

let adminToken: string;

beforeEach(async () => {
  await resetDb();
  adminToken = (await request(app).post('/api/auth/login').send(ADMIN_CREDS)).body.token;
});

const auth = () => ({ Authorization: `Bearer ${adminToken}` });

const validTxn = {
  cardNumHash:    CARD_HASH,
  typeCode:       '01',
  categoryCode:   1001,
  amount:         '100.00',
  merchantName:   'Coffee Shop',
  merchantCity:   'Springfield',
  merchantState:  'IL',
  merchantZip:    '62701',
  description:    'Coffee purchase',
};

// ── POST /api/transactions ────────────────────────────────────────────────

describe('POST /api/transactions', () => {
  it('creates a transaction and updates account balance', async () => {
    const res = await request(app)
      .post('/api/transactions')
      .set(auth())
      .send(validTxn);
    expect(res.status).toBe(201);
    expect(res.body).toHaveProperty('transactionId');
    expect(Number(res.body.amount)).toBe(100);

    // Verify balance was debited
    const acct = await pool.query(
      'SELECT current_balance FROM accounts WHERE account_id = $1',
      [ACCOUNT_ID],
    );
    // Initial balance was 500 (credit available).
    // Purchase of 100 reduces available credit: 500 - 100 = 400
    expect(Number(acct.rows[0].current_balance)).toBeCloseTo(400, 1);
  });

  it('posts a payment (typeCode=02) and restores credit balance', async () => {
    const res = await request(app)
      .post('/api/transactions')
      .set(auth())
      .send({ ...validTxn, typeCode: '02', categoryCode: 2001, amount: '200.00', description: 'Payment' });
    expect(res.status).toBe(201);

    const acct = await pool.query(
      'SELECT current_balance FROM accounts WHERE account_id = $1',
      [ACCOUNT_ID],
    );
    // Payment credits the account: 500 + 200 = 700
    expect(Number(acct.rows[0].current_balance)).toBeCloseTo(700, 1);
  });

  it('returns 422 when transaction would exceed credit limit', async () => {
    const res = await request(app)
      .post('/api/transactions')
      .set(auth())
      .send({ ...validTxn, amount: '99999.00' });
    expect(res.status).toBe(422);
    expect(res.body.error).toMatch(/CREDIT_LIMIT/i);
  });

  it('returns 404 for unknown card hash', async () => {
    const res = await request(app)
      .post('/api/transactions')
      .set(auth())
      .send({ ...validTxn, cardNumHash: 'a'.repeat(64) });
    expect(res.status).toBe(404);
  });

  it('returns 401 without token', async () => {
    const res = await request(app).post('/api/transactions').send(validTxn);
    expect(res.status).toBe(401);
  });
});

// ── GET /api/transactions/:id ─────────────────────────────────────────────

describe('GET /api/transactions/:id', () => {
  it('returns a transaction by id', async () => {
    const postRes = await request(app)
      .post('/api/transactions')
      .set(auth())
      .send(validTxn);
    const txnId = postRes.body.transactionId;

    const res = await request(app)
      .get(`/api/transactions/${txnId}`)
      .set(auth());
    expect(res.status).toBe(200);
    expect(res.body.transactionId).toBe(txnId);
    expect(Number(res.body.amount)).toBe(100);
  });

  it('returns 404 for non-existent transaction id', async () => {
    const res = await request(app)
      .get('/api/transactions/NOSUCHID')
      .set(auth());
    expect(res.status).toBe(404);
  });
});
