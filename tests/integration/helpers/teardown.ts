// globalTeardown: runs once after all integration test suites.
// Closes the pg.Pool to prevent Jest from hanging on open handles.

export default async function globalTeardown() {
  process.env.DB_NAME = 'carddemo_test';
  const pool = (await import('../../../src/db/pool')).default;
  await pool.end();
}
