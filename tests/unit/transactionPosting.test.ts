import { Decimal } from 'decimal.js';

// Pure unit tests for transaction posting business rules (CBTRN02C)
// No database connection needed

function isCredit(typeCode: string): boolean {
  return ['02', '03', '05'].includes(typeCode);
}

function applyAmount(balance: Decimal, amount: Decimal, typeCode: string): Decimal {
  return isCredit(typeCode) ? balance.plus(amount) : balance.minus(amount);
}

function checkCreditLimit(newBalance: Decimal, creditLimit: Decimal): boolean {
  // CBTRN02C business rule: balance must not go below negative credit limit
  return newBalance.greaterThanOrEqualTo(creditLimit.negated());
}

describe('Transaction Posting Business Rules (CBTRN02C)', () => {
  describe('credit/debit type classification', () => {
    it('typeCode 01 (Purchase) is a debit', () => expect(isCredit('01')).toBe(false));
    it('typeCode 02 (Payment)  is a credit', () => expect(isCredit('02')).toBe(true));
    it('typeCode 03 (Credit)   is a credit', () => expect(isCredit('03')).toBe(true));
    it('typeCode 04 (Auth)     is a debit',  () => expect(isCredit('04')).toBe(false));
    it('typeCode 05 (Refund)   is a credit', () => expect(isCredit('05')).toBe(true));
    it('typeCode 06 (Reversal) is a debit',  () => expect(isCredit('06')).toBe(false));
    it('typeCode 07 (Adjust)   is a debit',  () => expect(isCredit('07')).toBe(false));
  });

  describe('applyAmount', () => {
    it('debit reduces balance', () => {
      const result = applyAmount(new Decimal('1000'), new Decimal('250'), '01');
      expect(result.toFixed(2)).toBe('750.00');
    });

    it('payment increases balance', () => {
      const result = applyAmount(new Decimal('-500'), new Decimal('200'), '02');
      expect(result.toFixed(2)).toBe('-300.00');
    });

    it('refund increases balance', () => {
      const result = applyAmount(new Decimal('100'), new Decimal('50'), '05');
      expect(result.toFixed(2)).toBe('150.00');
    });

    it('handles exact zero balance', () => {
      const result = applyAmount(new Decimal('100'), new Decimal('100'), '01');
      expect(result.toFixed(2)).toBe('0.00');
    });
  });

  describe('checkCreditLimit', () => {
    const limit = new Decimal('5000');

    it('allows transaction within credit limit', () => {
      expect(checkCreditLimit(new Decimal('-4999.99'), limit)).toBe(true);
    });

    it('allows transaction at exact credit limit', () => {
      expect(checkCreditLimit(new Decimal('-5000.00'), limit)).toBe(true);
    });

    it('rejects transaction exceeding credit limit', () => {
      expect(checkCreditLimit(new Decimal('-5000.01'), limit)).toBe(false);
    });

    it('always allows positive balance', () => {
      expect(checkCreditLimit(new Decimal('0.01'), limit)).toBe(true);
    });
  });

  describe('Decimal precision (PCI-DSS financial accuracy)', () => {
    it('avoids floating-point errors in balance calculation', () => {
      // 0.1 + 0.2 = 0.30000000000000004 in IEEE 754
      const a = new Decimal('0.10');
      const b = new Decimal('0.20');
      expect(a.plus(b).toFixed(2)).toBe('0.30');
    });

    it('handles large transaction amounts accurately', () => {
      const balance = new Decimal('999999999.99');
      const charge  = new Decimal('0.01');
      expect(applyAmount(balance, charge, '01').toFixed(2)).toBe('999999999.98');
    });
  });
});
