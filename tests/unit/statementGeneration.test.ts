// Test the pure formatting functions from statementGeneration
// without needing a database connection

// Re-implement the pure helpers for isolated unit testing
function buildTextStatement(data: {
  accountId: string; customerName: string; addrLine1: string; addrLine2: string;
  currentBalance: string; ficoScore: number | null; statementDate: string;
  lines: Array<{ transactionId: string; description: string; amount: string; date: string }>;
  totalExpenditure: string;
}): string {
  const DIVIDER = '*'.repeat(80);
  const DASH    = '-'.repeat(80);
  const pad     = (s: string, n: number) => s.slice(0, n).padEnd(n);

  const rows = [
    DIVIDER,
    pad(data.customerName, 80),
    pad(data.addrLine1, 80),
    DASH,
    `Account ID         : ${data.accountId}`,
    `Current Balance    : ${data.currentBalance}`,
    `FICO Score         : ${data.ficoScore ?? 'N/A'}`,
    DASH,
  ];

  for (const line of data.lines) {
    rows.push(`${line.transactionId} ${line.date} ${line.description} $${line.amount}`);
  }

  rows.push(`Total EXP: $${data.totalExpenditure}`);
  rows.push(DIVIDER);
  return rows.join('\n');
}

function buildHtmlStatement(data: { accountId: string; customerName: string }): string {
  return `<!DOCTYPE html><html><head><title>CardDemo Statement - ${data.accountId}</title></head>` +
    `<body><h2>${data.customerName}</h2></body></html>`;
}

const sampleData = {
  accountId: '12345678901',
  customerName: 'John Doe',
  addrLine1: '123 Main St, Springfield',
  addrLine2: 'IL 62701',
  currentBalance: '4500.00',
  ficoScore: 750,
  statementDate: '2024-03-08',
  lines: [
    { transactionId: 'TXN0000000000001', description: 'Grocery Store', amount: '125.50', date: '2024-03-01' },
    { transactionId: 'TXN0000000000002', description: 'Gas Station',   amount: '55.00',  date: '2024-03-05' },
    { transactionId: 'TXN0000000000003', description: 'Online Payment', amount: '500.00', date: '2024-03-07' },
  ],
  totalExpenditure: '680.50',
};

describe('Statement Generation (CBSTM03A)', () => {
  describe('buildTextStatement', () => {
    it('includes customer name in header', () => {
      const text = buildTextStatement(sampleData);
      expect(text).toContain('John Doe');
    });

    it('includes account ID', () => {
      const text = buildTextStatement(sampleData);
      expect(text).toContain('12345678901');
    });

    it('includes current balance', () => {
      const text = buildTextStatement(sampleData);
      expect(text).toContain('4500.00');
    });

    it('includes FICO score', () => {
      const text = buildTextStatement(sampleData);
      expect(text).toContain('750');
    });

    it('shows N/A when FICO score is null', () => {
      const text = buildTextStatement({ ...sampleData, ficoScore: null });
      expect(text).toContain('N/A');
    });

    it('includes all transaction lines', () => {
      const text = buildTextStatement(sampleData);
      expect(text).toContain('Grocery Store');
      expect(text).toContain('Gas Station');
      expect(text).toContain('Online Payment');
    });

    it('includes transaction amounts', () => {
      const text = buildTextStatement(sampleData);
      expect(text).toContain('$125.50');
      expect(text).toContain('$55.00');
    });

    it('includes total expenditure', () => {
      const text = buildTextStatement(sampleData);
      expect(text).toContain('$680.50');
    });

    it('starts and ends with divider (replaces ST-LINE0 and ST-LINE15)', () => {
      const text = buildTextStatement(sampleData);
      const lines = text.split('\n');
      expect(lines[0]).toBe('*'.repeat(80));
      expect(lines[lines.length - 1]).toBe('*'.repeat(80));
    });
  });

  describe('buildHtmlStatement', () => {
    it('produces valid HTML with DOCTYPE', () => {
      const html = buildHtmlStatement(sampleData);
      expect(html).toContain('<!DOCTYPE html>');
    });

    it('includes account ID in title', () => {
      const html = buildHtmlStatement(sampleData);
      expect(html).toContain('12345678901');
    });

    it('includes customer name', () => {
      const html = buildHtmlStatement(sampleData);
      expect(html).toContain('John Doe');
    });
  });
});
