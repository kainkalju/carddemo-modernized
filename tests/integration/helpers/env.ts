// Sets test env vars BEFORE any module is imported.
// setupFiles runs before the test framework and before module resolution,
// so pool.ts picks up DB_NAME=carddemo_test when it creates the pg.Pool.
process.env.DB_HOST       = process.env.DB_HOST       || 'localhost';
process.env.DB_PORT       = process.env.DB_PORT       || '5432';
process.env.DB_NAME       = 'carddemo_test';
process.env.DB_USER       = process.env.DB_USER       || 'carddemo';
process.env.DB_PASSWORD   = process.env.DB_PASSWORD   || 'carddemo';
process.env.JWT_SECRET    = 'test-jwt-secret';
process.env.ENCRYPTION_KEY = '0'.repeat(64);
process.env.NODE_ENV      = 'test';
