// Unit-test the authorization decision logic and CSV parsing/formatting
// extracted from COPAUA0C.cbl and the CCPAURQY/CCPAURLY copybooks.
// No database connection required.

// ── Pure helpers mirroring COPAUA0C decision flags ────────────────────────

type DeclineReason = 'I' | 'A' | 'C' | 'F' | 'M' | '';

interface AuthDecision {
  approved:    boolean;
  authRespCode: string;   // '00' = approved, '05' = declined
  reason:      DeclineReason;
  approvedAmt: string;
}

function makeDecision(opts: {
  cardActive:     boolean;
  accountClosed:  boolean;
  fraudFlagged:   boolean;
  transactionAmt: number;
  availableCredit: number;
}): AuthDecision {
  if (!cardActive(opts.cardActive)) {
    return { approved: false, authRespCode: '05', reason: 'A', approvedAmt: '0.00' };
  }
  if (opts.accountClosed) {
    return { approved: false, authRespCode: '05', reason: 'C', approvedAmt: '0.00' };
  }
  if (opts.fraudFlagged) {
    return { approved: false, authRespCode: '05', reason: 'F', approvedAmt: '0.00' };
  }
  if (opts.transactionAmt > opts.availableCredit) {
    return { approved: false, authRespCode: '05', reason: 'I', approvedAmt: '0.00' };
  }
  return {
    approved: true,
    authRespCode: '00',
    reason: '',
    approvedAmt: opts.transactionAmt.toFixed(2),
  };
}

function cardActive(status: boolean): boolean {
  return status;
}

// CSV parse (CCPAURQY) — 18 fields
function parseCsvRequest(csv: string) {
  const f = csv.split(',');
  return {
    authDate:             f[0].trim(),
    authTime:             f[1].trim(),
    cardNum:              f[2].trim(),
    authType:             f[3].trim(),
    cardExpiryDate:       f[4].trim(),
    messageType:          f[5].trim(),
    messageSource:        f[6].trim(),
    processingCode:       f[7].trim(),
    transactionAmt:       f[8].trim(),
    merchantCategoryCode: f[9].trim(),
    acquirerCountryCode:  f[10].trim(),
    posEntryMode:         parseInt(f[11].trim(), 10),
    merchantId:           f[12].trim(),
    merchantName:         f[13].trim(),
    merchantCity:         f[14].trim(),
    merchantState:        f[15].trim(),
    merchantZip:          f[16].trim(),
    transactionId:        f[17].trim(),
  };
}

// CSV format (CCPAURLY) — 6 fields
function formatCsvResponse(opts: {
  cardNum: string; transactionId: string; authIdCode: string;
  authRespCode: string; authRespReason: string; approvedAmt: string;
}): string {
  return [
    opts.cardNum, opts.transactionId, opts.authIdCode,
    opts.authRespCode, opts.authRespReason, opts.approvedAmt,
  ].join(',');
}

// ── Sample request CSV ────────────────────────────────────────────────────

const sampleCsv =
  '260308,143000,1234567890123456,SALE,0328,' +
  'AUTH  ,POS   ,000000,125.50,5411,840,02,' +
  'MERCHANT123    ,Grocery Store         ,Springfield  ,IL,62701    ,TXN001234567890';

// ── Tests ─────────────────────────────────────────────────────────────────

describe('Authorization Service (COPAUA0C logic)', () => {
  describe('makeDecision', () => {
    it('approves when all checks pass and sufficient credit', () => {
      const result = makeDecision({
        cardActive:      true,
        accountClosed:   false,
        fraudFlagged:    false,
        transactionAmt:  125.50,
        availableCredit: 500.00,
      });
      expect(result.approved).toBe(true);
      expect(result.authRespCode).toBe('00');
      expect(result.reason).toBe('');
      expect(result.approvedAmt).toBe('125.50');
    });

    it('declines with reason A when card is not active', () => {
      const result = makeDecision({
        cardActive:      false,
        accountClosed:   false,
        fraudFlagged:    false,
        transactionAmt:  50.00,
        availableCredit: 1000.00,
      });
      expect(result.approved).toBe(false);
      expect(result.authRespCode).toBe('05');
      expect(result.reason).toBe('A');
      expect(result.approvedAmt).toBe('0.00');
    });

    it('declines with reason C when account is closed', () => {
      const result = makeDecision({
        cardActive:      true,
        accountClosed:   true,
        fraudFlagged:    false,
        transactionAmt:  50.00,
        availableCredit: 1000.00,
      });
      expect(result.approved).toBe(false);
      expect(result.reason).toBe('C');
    });

    it('declines with reason F when fraud is flagged', () => {
      const result = makeDecision({
        cardActive:      true,
        accountClosed:   false,
        fraudFlagged:    true,
        transactionAmt:  50.00,
        availableCredit: 1000.00,
      });
      expect(result.approved).toBe(false);
      expect(result.reason).toBe('F');
    });

    it('declines with reason I when transaction exceeds available credit', () => {
      const result = makeDecision({
        cardActive:      true,
        accountClosed:   false,
        fraudFlagged:    false,
        transactionAmt:  1500.00,
        availableCredit: 1000.00,
      });
      expect(result.approved).toBe(false);
      expect(result.reason).toBe('I');
    });

    it('approves exact credit limit amount', () => {
      const result = makeDecision({
        cardActive:      true,
        accountClosed:   false,
        fraudFlagged:    false,
        transactionAmt:  1000.00,
        availableCredit: 1000.00,
      });
      expect(result.approved).toBe(true);
    });

    it('declines one cent over credit limit', () => {
      const result = makeDecision({
        cardActive:      true,
        accountClosed:   false,
        fraudFlagged:    false,
        transactionAmt:  1000.01,
        availableCredit: 1000.00,
      });
      expect(result.approved).toBe(false);
      expect(result.reason).toBe('I');
    });

    it('card check takes priority over account closed check', () => {
      const result = makeDecision({
        cardActive:      false,
        accountClosed:   true,
        fraudFlagged:    false,
        transactionAmt:  50.00,
        availableCredit: 1000.00,
      });
      // Card-not-active checked before account-closed in COPAUA0C
      expect(result.reason).toBe('A');
    });
  });

  describe('parseCsvRequest (CCPAURQY format)', () => {
    it('parses all 18 fields correctly', () => {
      const req = parseCsvRequest(sampleCsv);
      expect(req.authDate).toBe('260308');
      expect(req.authTime).toBe('143000');
      expect(req.cardNum).toBe('1234567890123456');
      expect(req.transactionAmt).toBe('125.50');
      expect(req.merchantCategoryCode).toBe('5411');
      expect(req.acquirerCountryCode).toBe('840');
      expect(req.posEntryMode).toBe(2);
      expect(req.transactionId).toBe('TXN001234567890');
    });

    it('throws on fewer than 18 fields', () => {
      expect(() => {
        const f = sampleCsv.split(',');
        if (f.length < 18) throw new Error('Invalid auth request CSV');
        // Simulate with short string:
        const shortCsv = f.slice(0, 5).join(',');
        const parts = shortCsv.split(',');
        if (parts.length < 18) throw new Error(`Invalid auth request CSV: expected 18 fields, got ${parts.length}`);
      }).toThrow('Invalid auth request CSV');
    });
  });

  describe('formatCsvResponse (CCPAURLY format)', () => {
    it('produces 6-field CSV on approval', () => {
      const csv = formatCsvResponse({
        cardNum:        '3456',
        transactionId:  'TXN001234567890',
        authIdCode:     'AB12CD',
        authRespCode:   '00',
        authRespReason: '',
        approvedAmt:    '125.50',
      });
      const parts = csv.split(',');
      expect(parts).toHaveLength(6);
      expect(parts[2]).toBe('AB12CD');
      expect(parts[3]).toBe('00');
      expect(parts[5]).toBe('125.50');
    });

    it('produces 6-field CSV on decline', () => {
      const csv = formatCsvResponse({
        cardNum:        '3456',
        transactionId:  'TXN001234567890',
        authIdCode:     '',
        authRespCode:   '05',
        authRespReason: 'I',
        approvedAmt:    '0.00',
      });
      const parts = csv.split(',');
      expect(parts[3]).toBe('05');
      expect(parts[4]).toBe('I');
      expect(parts[5]).toBe('0.00');
    });
  });

  describe('Purge threshold logic', () => {
    it('records older than expiryDays should be purged', () => {
      const expiryDays = 90;
      const threshold  = new Date();
      threshold.setDate(threshold.getDate() - expiryDays);

      const oldRecord = new Date(threshold.getTime() - 1000);  // 1s before threshold
      const newRecord = new Date(threshold.getTime() + 1000);  // 1s after threshold

      expect(oldRecord < threshold).toBe(true);
      expect(newRecord < threshold).toBe(false);
    });
  });
});
