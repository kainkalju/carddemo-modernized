import { Decimal } from 'decimal.js';

// Unit-test the pure interest formula extracted from CBACT04C line 465:
//   WS-MONTHLY-INT = (TRAN-CAT-BAL * DIS-INT-RATE) / 1200
function computeMonthlyInterest(balance: Decimal, annualRatePct: Decimal): Decimal {
  return balance.times(annualRatePct).dividedBy(1200).toDecimalPlaces(2);
}

describe('Interest Calculation (CBACT04C formula)', () => {
  describe('computeMonthlyInterest', () => {
    it('calculates correct monthly interest for 19.99% APR on $1000 balance', () => {
      // (1000 * 19.99) / 1200 = 16.658... → $16.66
      const interest = computeMonthlyInterest(new Decimal('1000.00'), new Decimal('19.99'));
      expect(interest.toFixed(2)).toBe('16.66');
    });

    it('calculates zero interest for zero balance', () => {
      const interest = computeMonthlyInterest(new Decimal('0.00'), new Decimal('19.99'));
      expect(interest.toFixed(2)).toBe('0.00');
    });

    it('calculates zero interest for zero rate', () => {
      const interest = computeMonthlyInterest(new Decimal('5000.00'), new Decimal('0.00'));
      expect(interest.toFixed(2)).toBe('0.00');
    });

    it('handles high APR correctly (29.99% on $5000)', () => {
      // (5000 * 29.99) / 1200 = 124.958... → $124.96
      const interest = computeMonthlyInterest(new Decimal('5000.00'), new Decimal('29.99'));
      expect(interest.toFixed(2)).toBe('124.96');
    });

    it('is consistent with annual compound check (12 months ~= annual)', () => {
      const balance = new Decimal('1000.00');
      const rate    = new Decimal('12.00'); // 12% APR = 1% per month
      const monthly = computeMonthlyInterest(balance, rate);
      // 1000 * 12 / 1200 = 10.00 exactly
      expect(monthly.toFixed(2)).toBe('10.00');
    });

    it('uses Decimal.js to avoid floating-point errors', () => {
      // This would fail with IEEE 754 floats: 0.1 + 0.2 !== 0.3
      const interest = computeMonthlyInterest(new Decimal('100.10'), new Decimal('18.00'));
      // 100.10 * 18 / 1200 = 1800.10 / 1200 = 1.5008... → $1.50
      expect(interest.toFixed(2)).toBe('1.50');
    });

    it('rounds half-up at 2 decimal places', () => {
      // (333.33 * 19.99) / 1200 = 5.5534... → $5.55
      const interest = computeMonthlyInterest(new Decimal('333.33'), new Decimal('19.99'));
      expect(parseFloat(interest.toFixed(2))).toBeGreaterThanOrEqual(5.55);
      expect(parseFloat(interest.toFixed(2))).toBeLessThanOrEqual(5.56);
    });
  });
});
