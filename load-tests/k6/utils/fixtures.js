// Stable test data — must match seed data in src/db/seed.ts
import { createHash } from 'k6/crypto';

export const ACCOUNT_ID = '12345678901';
export const CARD_NUM   = '1234567890123456';
// SHA-256 of card number (matches hashValue() in authService.ts)
export const CARD_HASH  = createHash('sha256').update(CARD_NUM).digest('hex');
