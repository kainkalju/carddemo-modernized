import request from 'supertest';
import app from '../../src/app';
import { resetDb } from './helpers/truncate';
import { ADMIN_CREDS, USER_CREDS } from './helpers/fixtures';

let adminToken: string;
let userToken: string;

beforeEach(async () => {
  await resetDb();
  adminToken = (await request(app).post('/api/auth/login').send(ADMIN_CREDS)).body.token;
  userToken  = (await request(app).post('/api/auth/login').send(USER_CREDS)).body.token;
});

const auth = (token: string) => ({ Authorization: `Bearer ${token}` });

const newUser = {
  userId:    'NEWUSR01',
  firstName: 'New',
  lastName:  'User',
  password:  'NEWPASSWORD',
  userType:  'U',
};

// ── GET /api/users ────────────────────────────────────────────────────────

describe('GET /api/users', () => {
  it('returns user list for admin', async () => {
    const res = await request(app).get('/api/users').set(auth(adminToken));
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.data)).toBe(true);
    expect(res.body.data.some((u: any) => u.userId === 'ADMIN001')).toBe(true);
  });

  it('returns 403 for regular user', async () => {
    const res = await request(app).get('/api/users').set(auth(userToken));
    expect(res.status).toBe(403);
  });

  it('returns 401 without token', async () => {
    const res = await request(app).get('/api/users');
    expect(res.status).toBe(401);
  });
});

// ── POST /api/users ───────────────────────────────────────────────────────

describe('POST /api/users', () => {
  it('creates a new user as admin', async () => {
    const res = await request(app)
      .post('/api/users')
      .set(auth(adminToken))
      .send(newUser);
    expect(res.status).toBe(201);
    expect(res.body.userId).toBe('NEWUSR01');
    // Password must NEVER appear in the response
    expect(JSON.stringify(res.body)).not.toContain('NEWPASSWORD');
  });

  it('returns 409 for duplicate userId', async () => {
    await request(app).post('/api/users').set(auth(adminToken)).send(newUser);
    const res = await request(app)
      .post('/api/users')
      .set(auth(adminToken))
      .send(newUser);
    expect(res.status).toBe(409);
  });

  it('returns 403 for regular user', async () => {
    const res = await request(app)
      .post('/api/users')
      .set(auth(userToken))
      .send(newUser);
    expect(res.status).toBe(403);
  });
});

// ── PUT /api/users/:userId ────────────────────────────────────────────────

describe('PUT /api/users/:userId', () => {
  it('updates user first name as admin', async () => {
    const res = await request(app)
      .put('/api/users/USER0001')
      .set(auth(adminToken))
      .send({ firstName: 'Updated' });
    expect(res.status).toBe(200);
    expect(res.body.firstName).toBe('Updated');
  });

  it('returns 404 for non-existent user', async () => {
    const res = await request(app)
      .put('/api/users/NOSUCH99')
      .set(auth(adminToken))
      .send({ firstName: 'Ghost' });
    expect(res.status).toBe(404);
  });
});

// ── DELETE /api/users/:userId ─────────────────────────────────────────────

describe('DELETE /api/users/:userId', () => {
  it('deletes a user as admin', async () => {
    // Create then delete
    await request(app).post('/api/users').set(auth(adminToken)).send(newUser);
    const res = await request(app)
      .delete('/api/users/NEWUSR01')
      .set(auth(adminToken));
    expect(res.status).toBe(200);

    // Confirm gone
    const login = await request(app)
      .post('/api/auth/login')
      .send({ userId: 'NEWUSR01', password: 'NEWPASSWORD' });
    expect(login.status).toBe(401);
  });

  it('returns 404 for non-existent user', async () => {
    const res = await request(app)
      .delete('/api/users/NOSUCH99')
      .set(auth(adminToken));
    expect(res.status).toBe(404);
  });
});
