// Truncates mutable tables between tests and re-seeds base fixtures.
// Reference/lookup tables (transaction_types, transaction_categories,
// disclosure_groups) are left intact as they are seeded by schema.sql.
import pool from '../../../src/db/pool';
import { seedTest } from './seed';

export async function resetDb() {
  await pool.query(`
    TRUNCATE
      audit_logs,
      authorization_details,
      authorization_summaries,
      transaction_category_balances,
      transactions,
      card_xref,
      cards,
      accounts,
      customers,
      users
    RESTART IDENTITY CASCADE
  `);
  await seedTest();
}
