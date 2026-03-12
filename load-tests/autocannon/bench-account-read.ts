import autocannon from 'autocannon';
import { request as httpRequest } from 'http';

// CI benchmark for GET /api/accounts/:id (indexed read — should be very fast)
// Obtains a token first, then hammers the endpoint.
// Run: npm run bench:account

async function getToken(): Promise<string> {
  return new Promise((resolve, reject) => {
    const body = JSON.stringify({ userId: 'ADMIN001', password: 'PASSWORD' });
    const req = httpRequest(
      { hostname: 'localhost', port: 3000, path: '/api/auth/login', method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Content-Length': body.length } },
      (res) => {
        let data = '';
        res.on('data', (chunk) => { data += chunk; });
        res.on('end', () => resolve(JSON.parse(data).token));
      },
    );
    req.on('error', reject);
    req.write(body);
    req.end();
  });
}

(async () => {
  const token = await getToken();

  const instance = autocannon({
    url:         'http://localhost:3000/api/accounts/12345678901',
    connections: 100,
    duration:    15,
    headers:     { Authorization: `Bearer ${token}` },
    title:       'GET /api/accounts/:id — indexed read benchmark',
  }, (err, result) => {
    if (err) { console.error(err); process.exit(1); }

    const p95 = result.latency.p95;
    const p99 = result.latency.p99;
    console.log(`\np95: ${p95}ms  |  p99: ${p99}ms  |  avg req/s: ${result.requests.average.toFixed(0)}`);

    if (result.non2xx > result.requests.total * 0.001) {
      console.error('FAIL: error rate exceeds 0.1%');
      process.exit(1);
    }
    if (p99 > 100) {
      console.error(`FAIL: p99 ${p99}ms exceeds 100ms threshold`);
      process.exit(1);
    }
    console.log('PASS');
  });

  autocannon.track(instance, { renderProgressBar: true });
})();
