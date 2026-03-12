import { Worker, Queue } from 'bullmq';
import { Decimal } from 'decimal.js';
import pool from '../../db/pool';

// Replaces CBSTM03A + CBSTM03B + CREASTMT JCL
//
// CBSTM03A produces two output formats (lines 8-9):
//   1. Plain text statement (FD STMT-FILE, 80 chars/line)
//   2. HTML statement      (FD HTML-FILE, 100 chars/line)
//
// Algorithm:
//   Read transactions grouped by account/card (sorted by account then ts)
//   For each account group:
//     - Print header: customer name, address, account ID, balance, FICO score
//     - Print each transaction: ID, description, amount
//     - Print total expenditure
//
// Files replaced:
//   TRNXFILE (VSAM sequential, sorted by card) → PostgreSQL transactions (ORDER BY account, ts)
//   XREFFILE (VSAM random)                     → card_xref
//   Customer data                              → customers
//   ACCTFILE (VSAM random)                     → accounts
//   STMTFILE (sequential write, 80 chars)      → returned as text/JSON
//   HTMLFILE (sequential write, 100 chars)     → returned as HTML string

export const QUEUE_NAME = 'statement-generation';

export interface StatementJobData {
  date: string;                // YYYY-MM-DD - statement period end date
  accountId?: string;          // optional: generate for one account only
}

export interface StatementLine {
  transactionId: string;
  description:   string;
  amount:        string;
  date:          string;
}

export interface AccountStatement {
  accountId:       string;
  customerName:    string;
  addressLine1:    string;
  addressLine2:    string;
  currentBalance:  string;
  ficoScore:       number | null;
  statementDate:   string;
  transactions:    StatementLine[];
  totalExpenditure: string;
  textFormat:      string;
  htmlFormat:      string;
}

export interface StatementJobResult {
  date:              string;
  accountsProcessed: number;
  statements:        AccountStatement[];
  durationMs:        number;
}

export function createStatementGenerationWorker(redisOpts = { host: 'localhost', port: 6379 }) {
  const worker = new Worker<StatementJobData, StatementJobResult>(
    QUEUE_NAME,
    async (job) => {
      const startTime = Date.now();
      const { date, accountId } = job.data;
      console.log(`[CREASTMT] Generating statements for ${date}${accountId ? ` (account ${accountId})` : ''}`);

      // Get accounts to process
      const accountFilter = accountId ? 'AND a.account_id = $2' : '';
      const params: any[] = [date];
      if (accountId) params.push(accountId);

      // Replaces: reading TRNXFILE sequentially sorted by card/account
      // Join all required files at once (replaces multiple VSAM reads)
      const accountsRes = await pool.query(
        `SELECT DISTINCT t.account_id
         FROM transactions t
         WHERE DATE(t.orig_ts) <= $1 AND t.status = 'POSTED'
         ${accountFilter}
         ORDER BY t.account_id`,
        params
      );

      const statements: AccountStatement[] = [];

      for (let i = 0; i < accountsRes.rows.length; i++) {
        const acctId = String(accountsRes.rows[i].account_id);
        await job.updateProgress(Math.round((i / accountsRes.rows.length) * 100));

        const stmt = await generateStatement(acctId, date);
        if (stmt) statements.push(stmt);
      }

      const durationMs = Date.now() - startTime;
      console.log(`[CREASTMT] Done: ${statements.length} statements in ${durationMs}ms`);

      return {
        date,
        accountsProcessed: statements.length,
        statements,
        durationMs,
      };
    },
    { connection: redisOpts, concurrency: 2 }
  );

  worker.on('failed', (job, err) => {
    console.error(`[CREASTMT] Job ${job?.id} failed:`, err.message);
  });

  return worker;
}

async function generateStatement(accountId: string, date: string): Promise<AccountStatement | null> {
  // Get account + customer data in one query (replaces separate ACCTFILE + CUSTFILE reads via XREF)
  const metaRes = await pool.query(
    `SELECT
       a.account_id, a.current_balance, a.credit_limit,
       c.first_name, c.middle_name, c.last_name,
       c.addr_line1, c.addr_line2, c.addr_state_code, c.addr_zip,
       c.fico_credit_score
     FROM accounts a
     LEFT JOIN card_xref x ON x.account_id = a.account_id
     LEFT JOIN customers c ON c.customer_id = x.customer_id
     WHERE a.account_id = $1
     LIMIT 1`,
    [accountId]
  );

  if (metaRes.rows.length === 0) return null;
  const meta = metaRes.rows[0];

  const firstName   = (meta.first_name  || '').trim();
  const middleName  = (meta.middle_name || '').trim();
  const lastName    = (meta.last_name   || '').trim();
  const customerName = [firstName, middleName, lastName].filter(Boolean).join(' ');

  const addrLine1 = [
    meta.addr_line1 || '',
    meta.addr_line2 || '',
  ].filter(Boolean).join(', ');

  const addrLine2 = [
    meta.addr_state_code || '',
    meta.addr_zip        || '',
  ].filter(Boolean).join(' ');

  // Get transactions (replaces: sequential read of TRNXFILE filtered by card)
  const txnRes = await pool.query(
    `SELECT transaction_id, type_code, category_code, description, amount, orig_ts, source
     FROM transactions
     WHERE account_id = $1 AND DATE(orig_ts) <= $2 AND status = 'POSTED'
     ORDER BY orig_ts ASC`,
    [accountId, date]
  );

  const lines: StatementLine[] = txnRes.rows.map(row => ({
    transactionId: row.transaction_id,
    description:   row.description || `${row.type_code}/${row.category_code}`,
    amount:        new Decimal(row.amount).toFixed(2),
    date:          new Date(row.orig_ts).toISOString().split('T')[0],
  }));

  const totalExpenditure = txnRes.rows
    .reduce((sum, r) => sum.plus(new Decimal(r.amount)), new Decimal(0))
    .toFixed(2);

  const currentBalance = new Decimal(meta.current_balance).toFixed(2);

  // Generate plain text format (replaces: STMT-FILE write, 80 chars/line)
  const textFormat = buildTextStatement({
    accountId,
    customerName,
    addrLine1,
    addrLine2,
    currentBalance,
    ficoScore:       meta.fico_credit_score,
    statementDate:   date,
    lines,
    totalExpenditure,
  });

  // Generate HTML format (replaces: HTML-FILE write, 100 chars/line)
  const htmlFormat = buildHtmlStatement({
    accountId,
    customerName,
    addrLine1,
    addrLine2,
    currentBalance,
    ficoScore:       meta.fico_credit_score,
    statementDate:   date,
    lines,
    totalExpenditure,
  });

  return {
    accountId,
    customerName,
    addressLine1:    addrLine1,
    addressLine2:    addrLine2,
    currentBalance,
    ficoScore:       meta.fico_credit_score ?? null,
    statementDate:   date,
    transactions:    lines,
    totalExpenditure,
    textFormat,
    htmlFormat,
  };
}

// Replaces STMT-FILE sequential write (CBSTM03A ST-LINE0 through ST-LINE15)
function buildTextStatement(data: {
  accountId: string; customerName: string; addrLine1: string; addrLine2: string;
  currentBalance: string; ficoScore: number | null; statementDate: string;
  lines: StatementLine[]; totalExpenditure: string;
}): string {
  const DIVIDER  = '*'.repeat(80);
  const DASH     = '-'.repeat(80);
  const pad      = (s: string, n: number) => s.slice(0, n).padEnd(n);
  const padLeft  = (s: string, n: number) => s.slice(0, n).padStart(n);

  const rows: string[] = [
    DIVIDER,
    pad(`${data.customerName}`, 80),                         // ST-LINE1
    pad(data.addrLine1, 80),                                  // ST-LINE2
    pad(data.addrLine2, 80),                                  // ST-LINE3
    DASH,
    ' '.repeat(33) + 'Basic Details' + ' '.repeat(34),       // ST-LINE6
    `Account ID         : ${pad(data.accountId, 20)}`,        // ST-LINE7
    `Current Balance    : ${padLeft(data.currentBalance, 12)}`, // ST-LINE8
    `FICO Score         : ${data.ficoScore ?? 'N/A'}`,        // ST-LINE9
    DASH,
    ' '.repeat(30) + 'TRANSACTION SUMMARY' + ' '.repeat(31), // ST-LINE11
    DASH,
    `${'Tran ID'.padEnd(16)}${'Tran Details'.padEnd(51)}${'Tran Amount'.padStart(13)}`, // ST-LINE13
  ];

  for (const line of data.lines) {
    const desc   = pad(`${line.date} ${line.description}`, 49);
    const amount = padLeft(`$${line.amount}`, 13);
    rows.push(`${line.transactionId} ${desc}${amount}`);      // ST-LINE14
  }

  rows.push(`${'Total EXP:'.padEnd(67)}$${padLeft(data.totalExpenditure, 12)}`); // ST-LINE14A
  rows.push(DIVIDER);

  return rows.join('\n');
}

// Replaces HTML-FILE sequential write (CBSTM03A HTML-LINES section)
function buildHtmlStatement(data: {
  accountId: string; customerName: string; addrLine1: string; addrLine2: string;
  currentBalance: string; ficoScore: number | null; statementDate: string;
  lines: StatementLine[]; totalExpenditure: string;
}): string {
  const txnRows = data.lines.map(l =>
    `    <tr>
      <td>${esc(l.transactionId)}</td>
      <td>${esc(l.date)}</td>
      <td>${esc(l.description)}</td>
      <td class="amount">$${esc(l.amount)}</td>
    </tr>`
  ).join('\n');

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <title>CardDemo Statement - ${esc(data.accountId)}</title>
  <style>
    body { font-family: monospace; max-width: 900px; margin: 2rem auto; }
    table { width: 100%; border-collapse: collapse; }
    th, td { border: 1px solid #ccc; padding: 4px 8px; }
    th { background: #eee; }
    .amount { text-align: right; }
    .total { font-weight: bold; }
  </style>
</head>
<body>
  <h2>CardDemo Account Statement</h2>
  <p>${esc(data.customerName)}<br>${esc(data.addrLine1)}<br>${esc(data.addrLine2)}</p>
  <table>
    <tr><th>Account ID</th><td>${esc(data.accountId)}</td></tr>
    <tr><th>Statement Date</th><td>${esc(data.statementDate)}</td></tr>
    <tr><th>Current Balance</th><td>$${esc(data.currentBalance)}</td></tr>
    ${data.ficoScore !== null ? `<tr><th>FICO Score</th><td>${data.ficoScore}</td></tr>` : ''}
  </table>
  <h3>Transaction Summary</h3>
  <table>
    <thead>
      <tr><th>Tran ID</th><th>Date</th><th>Description</th><th>Amount</th></tr>
    </thead>
    <tbody>
${txnRows}
      <tr class="total"><td colspan="3">Total Expenditure</td><td class="amount">$${esc(data.totalExpenditure)}</td></tr>
    </tbody>
  </table>
</body>
</html>`;
}

function esc(s: string | number): string {
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function createStatementQueue(redisOpts = { host: 'localhost', port: 6379 }) {
  return new Queue<StatementJobData>(QUEUE_NAME, { connection: redisOpts });
}
