import autocannon from 'autocannon';

// CI benchmark for POST /api/auth/login
// Run: npm run bench:login (requires API + DB running)

const instance = autocannon({
  url:         'http://localhost:3000/api/auth/login',
  connections: 20,
  duration:    10,
  method:      'POST',
  headers:     { 'content-type': 'application/json' },
  body:        JSON.stringify({ userId: 'ADMIN001', password: 'PASSWORD' }),
  title:       'POST /api/auth/login — bcrypt throughput benchmark',
}, (err, result) => {
  if (err) { console.error(err); process.exit(1); }

  const p99 = result.latency.p99;
  const rps  = result.requests.average;
  console.log(`\np99: ${p99}ms  |  avg req/s: ${rps.toFixed(0)}`);

  // bcrypt is intentionally slow (10 rounds), so threshold is generous
  if (result.non2xx > result.requests.total * 0.01) {
    console.error(`FAIL: error rate exceeds 1%`);
    process.exit(1);
  }
  if (p99 > 2000) {
    console.error(`FAIL: p99 ${p99}ms exceeds 2000ms threshold`);
    process.exit(1);
  }
  console.log('PASS');
});

autocannon.track(instance, { renderProgressBar: true });
