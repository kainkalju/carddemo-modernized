// Stable constants matching the test seed data.
// These must stay in sync with tests/integration/helpers/seed.ts.
import { hashValue } from '../../../src/services/authService';

export const CARD_NUM    = '1234567890123456';
export const CARD_HASH   = hashValue(CARD_NUM);
export const ACCOUNT_ID  = '12345678901';
export const CUSTOMER_ID = '100000001';

export const ADMIN_CREDS = { userId: 'ADMIN001', password: 'PASSWORD' };
export const USER_CREDS  = { userId: 'USER0001', password: 'PASSWORD' };
