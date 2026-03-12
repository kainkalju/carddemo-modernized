import http from 'k6/http';
import { check } from 'k6';

export const BASE_URL = __ENV.BASE_URL || 'http://localhost:3000';

// Login and return JWT token. Call once per VU in setup() or init stage.
export function login(userId = 'ADMIN001', password = 'PASSWORD') {
  const res = http.post(
    `${BASE_URL}/api/auth/login`,
    JSON.stringify({ userId, password }),
    { headers: { 'Content-Type': 'application/json' } },
  );
  check(res, { 'login 200': (r) => r.status === 200 });
  return JSON.parse(res.body).token;
}

export function authHeaders(token) {
  return { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' };
}
