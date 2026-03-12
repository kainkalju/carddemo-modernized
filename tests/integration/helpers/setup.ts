// globalSetup: runs once before all integration test suites.
// Creates carddemo_test database, runs migrations, seeds base fixtures.
// Must NOT import app or pool at the top level — env vars are set here first.

import { Client } from 'pg';

export default async function globalSetup() {
  // Point to test DB
  process.env.DB_NAME       = 'carddemo_test';
  process.env.JWT_SECRET    = 'test-jwt-secret';
  process.env.ENCRYPTION_KEY = '0'.repeat(64);
  process.env.NODE_ENV      = 'test';

  const adminClient = new Client({
    host:     process.env.DB_HOST     || 'localhost',
    port:     parseInt(process.env.DB_PORT || '5432'),
    database: 'carddemo',          // connect to default DB to create test DB
    user:     process.env.DB_USER     || 'carddemo',
    password: process.env.DB_PASSWORD || 'carddemo',
  });

  await adminClient.connect();
  // Create test database if it doesn't exist
  const exists = await adminClient.query(
    `SELECT 1 FROM pg_database WHERE datname = 'carddemo_test'`,
  );
  if (exists.rows.length === 0) {
    await adminClient.query('CREATE DATABASE carddemo_test');
  }
  await adminClient.end();

  // Run migrations and seed on test DB (migrate() exported from pool.ts)
  const { migrate } = await import('../../../src/db/pool');
  await migrate();

  const { seedTest } = await import('./seed');
  await seedTest();
}
