import request from 'supertest';
import app from '../../src/app';
import { resetDb } from './helpers/truncate';
import { ADMIN_CREDS, USER_CREDS } from './helpers/fixtures';

beforeEach(async () => { await resetDb(); });

// ── POST /api/auth/login ───────────────────────────────────────────────────

describe('POST /api/auth/login', () => {
  it('returns 200 + JWT for valid admin credentials', async () => {
    const res = await request(app).post('/api/auth/login').send(ADMIN_CREDS);
    expect(res.status).toBe(200);
    expect(res.body).toHaveProperty('token');
    expect(typeof res.body.token).toBe('string');
    expect(res.body.user.userId).toBe('ADMIN001');
    expect(res.body.user.userType).toBe('A');
  });

  it('returns 200 + JWT for valid regular user credentials', async () => {
    const res = await request(app).post('/api/auth/login').send(USER_CREDS);
    expect(res.status).toBe(200);
    expect(res.body.user.userType).toBe('U');
  });

  it('returns 401 for wrong password', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({ userId: 'ADMIN001', password: 'WRONGPASSWORD' });
    expect(res.status).toBe(401);
  });

  it('returns 401 for non-existent user', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({ userId: 'NOUSER99', password: 'PASSWORD' });
    expect(res.status).toBe(401);
  });

  it('returns 400 when userId is missing', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({ password: 'PASSWORD' });
    expect(res.status).toBe(400);
  });
});

// ── GET /api/auth/me ──────────────────────────────────────────────────────

describe('GET /api/auth/me', () => {
  it('returns 200 with user payload for valid token', async () => {
    const loginRes = await request(app).post('/api/auth/login').send(ADMIN_CREDS);
    const token = loginRes.body.token;

    const res = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(200);
    expect(res.body.userId).toBe('ADMIN001');
  });

  it('returns 401 with no token', async () => {
    const res = await request(app).get('/api/auth/me');
    expect(res.status).toBe(401);
  });

  it('returns 401 with malformed token', async () => {
    const res = await request(app)
      .get('/api/auth/me')
      .set('Authorization', 'Bearer not.a.token');
    expect(res.status).toBe(401);
  });
});
