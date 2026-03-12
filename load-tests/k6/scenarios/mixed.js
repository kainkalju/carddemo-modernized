/**
 * k6 scenario: Realistic mixed workload
 * Mirrors CardDemo CICS peak-hour traffic distribution:
 *   60% account/card reads, 30% transaction posts, 10% transaction lists
 *
 * Run: k6 run load-tests/k6/scenarios/mixed.js
 */
import http from 'k6/http';
import { check, sleep } from 'k6';
import { login, authHeaders, BASE_URL } from '../utils/auth.js';
import { ACCOUNT_ID, CARD_HASH } from '../utils/fixtures.js';

export const options = {
  stages: [
    { duration: '2m',  target: 50  },  // ramp-up
    { duration: '5m',  target: 100 },  // sustained peak
    { duration: '1m',  target: 0   },  // ramp-down
  ],
  thresholds: {
    http_req_duration: ['p(95)<300', 'p(99)<600'],
    http_req_failed:   ['rate<0.02'],
  },
};

export function setup() {
  return { token: login() };
}

export default function ({ token }) {
  const roll = Math.random();

  if (roll < 0.40) {
    // Account read (CAVW)
    const res = http.get(
      `${BASE_URL}/api/accounts/${ACCOUNT_ID}`,
      { headers: authHeaders(token) },
    );
    check(res, { 'account read 200': (r) => r.status === 200 });

  } else if (roll < 0.60) {
    // Card read (CCDL)
    const res = http.get(
      `${BASE_URL}/api/cards/${CARD_HASH}`,
      { headers: authHeaders(token) },
    );
    check(res, { 'card read 200': (r) => r.status === 200 });

  } else if (roll < 0.90) {
    // Transaction post (CT02)
    const amount = (Math.random() * 20 + 5).toFixed(2);
    const res = http.post(
      `${BASE_URL}/api/transactions`,
      JSON.stringify({
        cardNumHash: CARD_HASH, typeCode: '01', categoryCode: 1001,
        amount, merchantName: 'Mixed Load Store', merchantCity: 'Springfield',
        merchantState: 'IL', description: 'mixed load test',
      }),
      { headers: authHeaders(token) },
    );
    check(res, { 'txn post 201 or 422': (r) => r.status === 201 || r.status === 422 });

  } else {
    // Transaction list (CT00)
    const res = http.get(
      `${BASE_URL}/api/accounts/${ACCOUNT_ID}/transactions?limit=10`,
      { headers: authHeaders(token) },
    );
    check(res, { 'txn list 200': (r) => r.status === 200 });
  }

  sleep(Math.random() * 0.5 + 0.1);  // 0.1–0.6s think time
}
