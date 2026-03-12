// Test seed — re-used by globalSetup and truncate helper.
// Mirrors src/db/seed.ts but targets carddemo_test.
import pool from '../../../src/db/pool';
import { createUser, hashValue } from '../../../src/services/authService';

export const CARD_NUM  = '1234567890123456';
export const CARD_HASH = hashValue(CARD_NUM);
export const ACCOUNT_ID = '12345678901';
export const CUSTOMER_ID = '100000001';

export async function seedTest() {
  // Users
  await createUser('ADMIN001', 'Admin', 'User', 'PASSWORD', 'A').catch(() => {});
  await createUser('USER0001', 'Regular', 'User', 'PASSWORD', 'U').catch(() => {});

  // Customer
  await pool.query(`
    INSERT INTO customers (customer_id, first_name, last_name, addr_state_code,
                           addr_zip, primary_cardholder, fico_credit_score)
    VALUES (100000001, 'John', 'Doe', 'CA', '90210', 'Y', 750)
    ON CONFLICT DO NOTHING
  `);

  // Disclosure group
  await pool.query(`
    INSERT INTO disclosure_groups (group_id, type_code, category_code, interest_rate)
    VALUES ('GROUP001', '01', 1001, 19.99)
    ON CONFLICT DO NOTHING
  `);

  // Account
  await pool.query(`
    INSERT INTO accounts (account_id, active_status, current_balance, credit_limit,
                          cash_credit_limit, open_date, group_id)
    VALUES (12345678901, 'A', 500.00, 5000.00, 1000.00, '2020-01-01', 'GROUP001')
    ON CONFLICT DO NOTHING
  `);

  // Card
  await pool.query(`
    INSERT INTO cards (card_num_last4, card_num_hash, account_id,
                       embossed_name, expiry_date, active_status)
    VALUES ($1, $2, 12345678901, 'JOHN DOE', '2027-12-31', 'A')
    ON CONFLICT DO NOTHING
  `, [CARD_NUM.slice(-4), CARD_HASH]);

  // Card XREF
  await pool.query(`
    INSERT INTO card_xref (card_num_hash, customer_id, account_id)
    VALUES ($1, 100000001, 12345678901)
    ON CONFLICT DO NOTHING
  `, [CARD_HASH]);
}
