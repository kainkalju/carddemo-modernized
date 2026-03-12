import { hashValue, encryptField, decryptField } from '../../src/services/authService';

describe('authService - crypto utilities', () => {
  describe('hashValue', () => {
    it('produces a deterministic SHA-256 hex string', () => {
      const h1 = hashValue('1234567890123456');
      const h2 = hashValue('1234567890123456');
      expect(h1).toBe(h2);
      expect(h1).toHaveLength(64);
      expect(h1).toMatch(/^[a-f0-9]+$/);
    });

    it('produces different hashes for different inputs', () => {
      expect(hashValue('1234567890123456')).not.toBe(hashValue('9876543210987654'));
    });

    it('satisfies PCI-DSS card number hashing (no plaintext stored)', () => {
      const cardNum  = '4111111111111111';
      const hash     = hashValue(cardNum);
      expect(hash).not.toContain(cardNum);
    });
  });

  describe('encryptField / decryptField', () => {
    beforeAll(() => {
      process.env.ENCRYPTION_KEY = '0'.repeat(64);
    });

    it('round-trips plaintext through AES-256-CBC', () => {
      const original  = 'GOVT-ID-123456';
      const encrypted = encryptField(original);
      const decrypted = decryptField(encrypted);
      expect(decrypted).toBe(original);
    });

    it('produces different ciphertext for the same plaintext (random IV)', () => {
      const a = encryptField('test');
      const b = encryptField('test');
      expect(a).not.toBe(b);
    });

    it('ciphertext does not contain plaintext', () => {
      const ssn       = '123456789';
      const encrypted = encryptField(ssn);
      expect(encrypted).not.toContain(ssn);
    });
  });
});
