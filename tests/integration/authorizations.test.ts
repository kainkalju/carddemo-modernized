import request from 'supertest';
import app from '../../src/app';
import { resetDb } from './helpers/truncate';
import { ADMIN_CREDS, USER_CREDS, ACCOUNT_ID, CARD_HASH } from './helpers/fixtures';
import { processAuthorization } from '../../src/services/authorizationService';

let adminToken: string;
let userToken: string;

beforeEach(async () => {
  await resetDb();
  adminToken = (await request(app).post('/api/auth/login').send(ADMIN_CREDS)).body.token;
  userToken  = (await request(app).post('/api/auth/login').send(USER_CREDS)).body.token;
});

const auth = (token: string) => ({ Authorization: `Bearer ${token}` });

const sampleAuthReq = {
  authDate:             '260308',
  authTime:             '143000',
  cardNum:              '1234567890123456',
  authType:             'SALE',
  cardExpiryDate:       '2712',
  messageType:          'AUTH  ',
  messageSource:        'POS   ',
  processingCode:       '000000',
  transactionAmt:       '50.00',
  merchantCategoryCode: '5411',
  acquirerCountryCode:  '840',
  posEntryMode:         2,
  merchantId:           'MERCHANT001    ',
  merchantName:         'Grocery Store         ',
  merchantCity:         'Springfield  ',
  merchantState:        'IL',
  merchantZip:          '62701    ',
  transactionId:        'TXN000000000001',
};

// ── GET /api/authorizations/summary/:accountId ────────────────────────────

describe('GET /api/authorizations/summary/:accountId', () => {
  it('returns 404 when no summary exists yet', async () => {
    const res = await request(app)
      .get(`/api/authorizations/summary/${ACCOUNT_ID}`)
      .set(auth(adminToken));
    expect(res.status).toBe(404);
  });

  it('returns summary after a processed authorization', async () => {
    await processAuthorization(sampleAuthReq);

    const res = await request(app)
      .get(`/api/authorizations/summary/${ACCOUNT_ID}`)
      .set(auth(adminToken));
    expect(res.status).toBe(200);
    expect(Number(res.body.approved_auth_cnt)).toBeGreaterThan(0);
  });

  it('returns 401 without token', async () => {
    const res = await request(app).get(`/api/authorizations/summary/${ACCOUNT_ID}`);
    expect(res.status).toBe(401);
  });

  it('returns 403 for regular user', async () => {
    const res = await request(app)
      .get(`/api/authorizations/summary/${ACCOUNT_ID}`)
      .set(auth(userToken));
    expect(res.status).toBe(403);
  });
});

// ── GET /api/authorizations?accountId= ────────────────────────────────────

describe('GET /api/authorizations', () => {
  it('returns 400 without accountId param', async () => {
    const res = await request(app)
      .get('/api/authorizations')
      .set(auth(adminToken));
    expect(res.status).toBe(400);
  });

  it('returns empty list initially', async () => {
    const res = await request(app)
      .get(`/api/authorizations?accountId=${ACCOUNT_ID}`)
      .set(auth(adminToken));
    expect(res.status).toBe(200);
    expect(res.body.data).toHaveLength(0);
  });

  it('returns detail records after a processed authorization', async () => {
    await processAuthorization(sampleAuthReq);

    const res = await request(app)
      .get(`/api/authorizations?accountId=${ACCOUNT_ID}`)
      .set(auth(adminToken));
    expect(res.status).toBe(200);
    expect(res.body.data.length).toBeGreaterThan(0);
    expect(res.body.data[0]).toHaveProperty('auth_resp_code');
  });
});

// ── GET /api/authorizations/:id ───────────────────────────────────────────

describe('GET /api/authorizations/:id', () => {
  it('returns a detail record by id', async () => {
    await processAuthorization(sampleAuthReq);

    const listRes = await request(app)
      .get(`/api/authorizations?accountId=${ACCOUNT_ID}`)
      .set(auth(adminToken));
    const detailId = listRes.body.data[0].id;

    const res = await request(app)
      .get(`/api/authorizations/${detailId}`)
      .set(auth(adminToken));
    expect(res.status).toBe(200);
    expect(res.body.transaction_id).toBe('TXN000000000001');
  });

  it('returns 404 for non-existent id', async () => {
    const res = await request(app)
      .get('/api/authorizations/999999')
      .set(auth(adminToken));
    expect(res.status).toBe(404);
  });
});

// ── PUT /api/authorizations/:id/fraud ────────────────────────────────────

describe('PUT /api/authorizations/:id/fraud', () => {
  it('marks a record as fraud', async () => {
    await processAuthorization(sampleAuthReq);
    const listRes = await request(app)
      .get(`/api/authorizations?accountId=${ACCOUNT_ID}`)
      .set(auth(adminToken));
    const detailId = listRes.body.data[0].id;

    const res = await request(app)
      .put(`/api/authorizations/${detailId}/fraud`)
      .set(auth(adminToken))
      .send({ fraud: true });
    expect(res.status).toBe(200);
    expect(res.body.fraud).toBe(true);

    // Verify stored
    const check = await request(app)
      .get(`/api/authorizations/${detailId}`)
      .set(auth(adminToken));
    expect(check.body.auth_fraud).toBe('F');
  });

  it('returns 400 when fraud field is missing', async () => {
    const res = await request(app)
      .put('/api/authorizations/1/fraud')
      .set(auth(adminToken))
      .send({});
    expect(res.status).toBe(400);
  });

  it('returns 403 for regular user', async () => {
    const res = await request(app)
      .put('/api/authorizations/1/fraud')
      .set(auth(userToken))
      .send({ fraud: true });
    expect(res.status).toBe(403);
  });
});
