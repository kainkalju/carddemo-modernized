import autocannon from 'autocannon';

// Quick CI benchmark for GET /health
// Run: npm run bench:health (requires API running on localhost:3000)

const instance = autocannon({
  url:         'http://localhost:3000/health',
  connections: 50,
  duration:    10,
  title:       'GET /health — smoke benchmark',
}, (err, result) => {
  if (err) { console.error(err); process.exit(1); }

  const p99 = result.latency.p99;
  console.log(`\np99 latency: ${p99}ms`);

  if (result.errors > 0) {
    console.error(`FAIL: ${result.errors} errors`);
    process.exit(1);
  }
  if (p99 > 50) {
    console.error(`FAIL: p99 ${p99}ms exceeds 50ms threshold`);
    process.exit(1);
  }
  console.log('PASS');
});

autocannon.track(instance, { renderProgressBar: true });
