/**
 * k6 scenario: Concurrent transaction posting
 * Replaces CICS CT02 (COTRN02C) — tests PostgreSQL FOR UPDATE row locking under load
 *
 * Run: k6 run load-tests/k6/scenarios/transaction-post.js
 */
import http from 'k6/http';
import { check, sleep } from 'k6';
import { Counter } from 'k6/metrics';
import { login, authHeaders, BASE_URL } from '../utils/auth.js';
import { CARD_HASH } from '../utils/fixtures.js';

const creditLimitErrors = new Counter('credit_limit_errors');

export const options = {
  stages: [
    { duration: '10s', target: 5  },
    { duration: '60s', target: 20 },
    { duration: '10s', target: 0  },
  ],
  thresholds: {
    http_req_duration:    ['p(95)<500'],
    http_req_failed:      ['rate<0.05'],  // some 422s expected (credit limit) — not failures
    credit_limit_errors:  ['count<100'],
  },
};

export function setup() {
  return { token: login() };
}

export default function ({ token }) {
  const amount = (Math.random() * 10 + 1).toFixed(2);  // $1–$11 random purchase

  const res = http.post(
    `${BASE_URL}/api/transactions`,
    JSON.stringify({
      cardNumHash:   CARD_HASH,
      typeCode:      '01',
      categoryCode:  1001,
      amount,
      merchantName:  'Load Test Store',
      merchantCity:  'Springfield',
      merchantState: 'IL',
      description:   'k6 load test transaction',
    }),
    { headers: authHeaders(token) },
  );

  if (res.status === 422) {
    creditLimitErrors.add(1);
  } else {
    check(res, {
      'transaction posted (201)': (r) => r.status === 201,
      'has transactionId':        (r) => !!JSON.parse(r.body).transactionId,
    });
  }

  sleep(0.5);
}
