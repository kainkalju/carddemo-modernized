"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.migrate = migrate;
exports.withTransaction = withTransaction;
const pg_1 = require("pg");
const fs_1 = require("fs");
const path_1 = require("path");
const pool = new pg_1.Pool({
    host: process.env.DB_HOST || 'localhost',
    port: parseInt(process.env.DB_PORT || '5432'),
    database: process.env.DB_NAME || 'carddemo',
    user: process.env.DB_USER || 'carddemo',
    password: process.env.DB_PASSWORD || 'carddemo',
    max: parseInt(process.env.DB_POOL_MAX || '20'),
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 5000,
});
pool.on('error', (err) => {
    console.error('Unexpected error on idle PostgreSQL client', err);
});
async function migrate() {
    const sql = (0, fs_1.readFileSync)((0, path_1.join)(__dirname, 'schema.sql'), 'utf-8');
    await pool.query(sql);
}
// Convenience helper for transactions across multiple queries
async function withTransaction(fn) {
    const client = await pool.connect();
    try {
        await client.query('BEGIN');
        const result = await fn(client);
        await client.query('COMMIT');
        return result;
    }
    catch (err) {
        await client.query('ROLLBACK');
        throw err;
    }
    finally {
        client.release();
    }
}
exports.default = pool;
//# sourceMappingURL=pool.js.map