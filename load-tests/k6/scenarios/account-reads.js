/**
 * k6 scenario: Account read workload
 * Replaces CICS CAVW (COACTVWC) — most frequent mainframe transaction
 *
 * Run: k6 run load-tests/k6/scenarios/account-reads.js
 */
import http from 'k6/http';
import { check, sleep } from 'k6';
import { login, authHeaders, BASE_URL } from '../utils/auth.js';
import { ACCOUNT_ID } from '../utils/fixtures.js';

export const options = {
  stages: [
    { duration: '10s', target: 20  },
    { duration: '60s', target: 100 },
    { duration: '10s', target: 0   },
  ],
  thresholds: {
    http_req_duration: ['p(95)<100', 'p(99)<200'],  // indexed PK read — must be fast
    http_req_failed:   ['rate<0.001'],
  },
};

// Login once per VU before tests start
export function setup() {
  return { token: login() };
}

export default function ({ token }) {
  const res = http.get(
    `${BASE_URL}/api/accounts/${ACCOUNT_ID}`,
    { headers: authHeaders(token) },
  );

  check(res, {
    'status is 200':     (r) => r.status === 200,
    'has accountId':     (r) => JSON.parse(r.body).accountId === ACCOUNT_ID,
    'has creditLimit':   (r) => JSON.parse(r.body).creditLimit !== undefined,
  });

  sleep(0.1);
}
