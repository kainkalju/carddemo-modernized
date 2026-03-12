/**
 * k6 scenario: Login throughput
 * Replaces CICS CC00 (COSGN00C) load profile
 *
 * Run: k6 run load-tests/k6/scenarios/auth.js
 */
import http from 'k6/http';
import { check, sleep } from 'k6';
import { BASE_URL } from '../utils/auth.js';

export const options = {
  stages: [
    { duration: '10s', target: 10  },  // warm-up
    { duration: '60s', target: 50  },  // sustained load
    { duration: '10s', target: 0   },  // ramp-down
  ],
  thresholds: {
    http_req_duration:        ['p(95)<500'],   // bcrypt is slow; 500ms p95 is fine
    http_req_failed:          ['rate<0.01'],   // < 1% errors
    'checks':                 ['rate>0.99'],
  },
};

export default function () {
  const res = http.post(
    `${BASE_URL}/api/auth/login`,
    JSON.stringify({ userId: 'ADMIN001', password: 'PASSWORD' }),
    { headers: { 'Content-Type': 'application/json' } },
  );

  check(res, {
    'status is 200':     (r) => r.status === 200,
    'has token':         (r) => !!JSON.parse(r.body).token,
    'userType is A':     (r) => JSON.parse(r.body).user?.userType === 'A',
  });

  sleep(1);
}
