// Development seed - mirrors CardDemo sample data (app/data/ASCII/)
// Users match legacy: ADMIN001 / USER0001 (passwords from USRSEC sample)
import 'dotenv/config';
import pool from './pool';
import { createUser, hashValue } from '../services/authService';

async function seed() {
  console.log('Seeding development data...');

  // Users (from AWS.M2.CARDDEMO.USRSEC.PS sample)
  await createUser('ADMIN001', 'Admin', 'User', 'PASSWORD', 'A').catch(() => {});
  await createUser('USER0001', 'Regular', 'User', 'PASSWORD', 'U').catch(() => {});

  // Transaction types are seeded by schema.sql

  // Sample customer
  await pool.query(`
    INSERT INTO customers (customer_id, first_name, last_name, addr_state_code,
                           addr_zip, primary_cardholder, fico_credit_score)
    VALUES (100000001, 'John', 'Doe', 'CA', '90210', 'Y', 750)
    ON CONFLICT DO NOTHING
  `);

  // Sample account
  await pool.query(`
    INSERT INTO accounts (account_id, active_status, current_balance, credit_limit,
                          cash_credit_limit, open_date, group_id)
    VALUES (12345678901, 'A', 500.00, 5000.00, 1000.00, '2020-01-01', 'GROUP001')
    ON CONFLICT DO NOTHING
  `);

  // Disclosure group sample
  await pool.query(`
    INSERT INTO disclosure_groups (group_id, type_code, category_code, interest_rate)
    VALUES ('GROUP001', '01', 1001, 19.99)
    ON CONFLICT DO NOTHING
  `);

  // Sample card (card number 1234567890123456 → stored as hash + last4)
  const cardNum     = '1234567890123456';
  const cardHash    = hashValue(cardNum);
  const cardLast4   = cardNum.slice(-4);

  await pool.query(`
    INSERT INTO cards (card_num_last4, card_num_hash, account_id,
                       embossed_name, expiry_date, active_status)
    VALUES ($1, $2, 12345678901, 'JOHN DOE', '2027-12-31', 'A')
    ON CONFLICT DO NOTHING
  `, [cardLast4, cardHash]);

  // Card XREF
  await pool.query(`
    INSERT INTO card_xref (card_num_hash, customer_id, account_id)
    VALUES ($1, 100000001, 12345678901)
    ON CONFLICT DO NOTHING
  `, [cardHash]);

  console.log('Seed complete.');
  console.log('');
  console.log('Test credentials:');
  console.log('  Admin - userId: ADMIN001  password: PASSWORD');
  console.log('  User  - userId: USER0001  password: PASSWORD');
  console.log('');
  console.log('Sample data:');
  console.log('  Account ID: 12345678901');
  console.log(`  Card hash:  ${cardHash} (card: ${cardNum})`);
}

seed().then(() => process.exit(0)).catch(err => {
  console.error(err);
  process.exit(1);
});
