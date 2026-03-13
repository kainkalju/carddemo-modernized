import { Worker, Queue } from 'bullmq';
import pool from '../../db/pool';

// ============================================================
// Transaction Report Worker — replaces CBTRN03C COBOL program + TRANREPT JCL
// Input:  transactions + accounts + customers (date range / account filter)
// Output: formatted text report + HTML report (stored in report_output)
//
// Triggered:
//   - On-demand via GET /api/reports/transactions (inline, small ranges)
//   - As a BullMQ job via submitJob.ts transaction-report [from] [to] [accountId?]
// ============================================================

export const QUEUE_NAME = 'transaction-report';

export interface ReportJobData {
  from:       string;   // YYYY-MM-DD
  to:         string;   // YYYY-MM-DD
  accountId?: string;
  format?:    'text' | 'html';
}

export interface ReportLine {
  transactionId: string;
  accountId:     string;
  customerName:  string;
  typeCode:      string;
  categoryCode:  number;
  amount:        string;
  origTs:        string;
  status:        string;
  merchantName?: string;
  description?:  string;
}

export interface ReportResult {
  from:      string;
  to:        string;
  accountId?: string;
  count:     number;
  totalDebit:  string;
  totalCredit: string;
  lines:     ReportLine[];
  text:      string;
  html:      string;
}

// ── Core report generator ─────────────────────────────────────────────────────
export async function generateTransactionReport(data: ReportJobData): Promise<ReportResult> {
  const { from, to, accountId } = data;

  const conditions = [`t.orig_ts >= $1`, `t.orig_ts < ($2::date + interval '1 day')`];
  const params: any[] = [from, to];

  if (accountId) {
    conditions.push(`t.account_id = $${params.push(accountId)}`);
  }

  const where = `WHERE ${conditions.join(' AND ')}`;

  // Replaces CBTRN03C sequential scan + ACCTDAT + CUSTDAT enrichment
  const res = await pool.query(
    `SELECT
       t.transaction_id, t.account_id, t.type_code, t.category_code,
       t.amount, t.orig_ts, t.status, t.merchant_name, t.description,
       COALESCE(c.first_name || ' ' || c.last_name, 'UNKNOWN') AS customer_name
     FROM transactions t
     LEFT JOIN card_xref x ON x.account_id = t.account_id
     LEFT JOIN customers c ON c.customer_id = x.customer_id
     ${where}
     ORDER BY t.account_id, t.orig_ts ASC`,
    params,
  );

  const lines: ReportLine[] = res.rows.map(r => ({
    transactionId: r.transaction_id,
    accountId:     String(r.account_id),
    customerName:  r.customer_name,
    typeCode:      r.type_code,
    categoryCode:  parseInt(r.category_code),
    amount:        parseFloat(r.amount).toFixed(2),
    origTs:        new Date(r.orig_ts).toISOString(),
    status:        r.status,
    merchantName:  r.merchant_name || undefined,
    description:   r.description   || undefined,
  }));

  let totalDebit  = 0;
  let totalCredit = 0;
  for (const l of lines) {
    const amt = parseFloat(l.amount);
    if (amt < 0) totalCredit += Math.abs(amt);
    else         totalDebit  += amt;
  }

  const text = buildTextReport(lines, from, to, accountId, totalDebit, totalCredit);
  const html = buildHtmlReport(lines, from, to, accountId, totalDebit, totalCredit);

  return {
    from,
    to,
    accountId,
    count:       lines.length,
    totalDebit:  totalDebit.toFixed(2),
    totalCredit: totalCredit.toFixed(2),
    lines,
    text,
    html,
  };
}

// ── Text report formatter — mirrors CBTRN03C PAGE HEADER / DETAIL / TOTAL ────
function buildTextReport(
  lines: ReportLine[],
  from: string,
  to: string,
  accountId: string | undefined,
  totalDebit: number,
  totalCredit: number,
): string {
  const pad = (s: string | number, n: number) => String(s).padEnd(n).slice(0, n);
  const now = new Date().toISOString().slice(0, 19).replace('T', ' ');

  const rows = lines.map(l =>
    `${pad(l.accountId, 11)}  ${pad(l.customerName, 20)}  ` +
    `${pad(l.typeCode, 2)}  ${pad(l.categoryCode, 4)}  ` +
    `${pad(l.amount.padStart(12), 12)}  ` +
    `${pad(l.origTs.slice(0, 10), 10)}  ` +
    `${pad(l.status, 7)}  ${pad(l.merchantName || l.description || '', 20)}`
  );

  return [
    `CARDDEMO TRANSACTION REPORT`,
    `Generated: ${now}`,
    `Date Range: ${from} to ${to}${accountId ? `   Account: ${accountId}` : ''}`,
    `${'─'.repeat(99)}`,
    `${'ACCOUNT'.padEnd(11)}  ${'CUSTOMER'.padEnd(20)}  TY  CAT   ${'AMOUNT'.padStart(12)}  DATE        STATUS   MERCHANT/DESC`,
    `${'─'.repeat(99)}`,
    ...rows,
    `${'─'.repeat(99)}`,
    `TOTAL RECORDS: ${lines.length}    TOTAL DEBITS: ${totalDebit.toFixed(2).padStart(14)}    TOTAL CREDITS: ${totalCredit.toFixed(2).padStart(14)}`,
  ].join('\n');
}

// ── HTML report formatter ─────────────────────────────────────────────────────
function buildHtmlReport(
  lines: ReportLine[],
  from: string,
  to: string,
  accountId: string | undefined,
  totalDebit: number,
  totalCredit: number,
): string {
  const rows = lines.map(l => `
    <tr>
      <td>${l.accountId}</td>
      <td>${escHtml(l.customerName)}</td>
      <td>${l.typeCode}</td>
      <td>${l.categoryCode}</td>
      <td class="${parseFloat(l.amount) < 0 ? 'cr' : 'dr'}">${l.amount}</td>
      <td>${l.origTs.slice(0, 10)}</td>
      <td>${l.status}</td>
      <td>${escHtml(l.merchantName || l.description || '')}</td>
    </tr>`).join('');

  return `<!DOCTYPE html>
<html><head><meta charset="utf-8">
<title>CardDemo Transaction Report ${from} – ${to}</title>
<style>
  body { font-family: monospace; font-size: 13px; }
  h2 { color: #003300; }
  table { border-collapse: collapse; width: 100%; }
  th { background: #003300; color: #00ff41; padding: 4px 8px; text-align: left; }
  td { padding: 3px 8px; border-bottom: 1px solid #ddd; }
  tr:nth-child(even) { background: #f0fff0; }
  .dr { text-align: right; }
  .cr { text-align: right; color: #990000; }
  tfoot td { font-weight: bold; background: #eee; }
</style></head><body>
<h2>CardDemo Transaction Report</h2>
<p>Date range: <strong>${from}</strong> to <strong>${to}</strong>${accountId ? ` &nbsp;|&nbsp; Account: <strong>${accountId}</strong>` : ''}</p>
<table>
  <thead><tr>
    <th>Account</th><th>Customer</th><th>Type</th><th>Cat</th>
    <th>Amount</th><th>Date</th><th>Status</th><th>Merchant/Desc</th>
  </tr></thead>
  <tbody>${rows}</tbody>
  <tfoot><tr>
    <td colspan="4">Records: ${lines.length}</td>
    <td>Debits: ${totalDebit.toFixed(2)}</td>
    <td colspan="3">Credits: ${totalCredit.toFixed(2)}</td>
  </tr></tfoot>
</table></body></html>`;
}

function escHtml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

// ── BullMQ worker factory ─────────────────────────────────────────────────────
export function createTransactionReportWorker(
  redisOpts = { host: 'localhost', port: 6379 },
) {
  const worker = new Worker<ReportJobData, ReportResult>(
    QUEUE_NAME,
    async (job) => {
      console.log(`[TRANREPT] Generating report ${job.data.from} → ${job.data.to}`);
      const result = await generateTransactionReport(job.data);
      console.log(`[TRANREPT] Done — ${result.count} records`);
      return result;
    },
    { connection: redisOpts },
  );

  worker.on('failed', (job, err) =>
    console.error(`[TRANREPT] Job ${job?.id} failed: ${err.message}`),
  );

  return worker;
}

// ── Queue factory ─────────────────────────────────────────────────────────────
export function createTransactionReportQueue(
  redisOpts = { host: 'localhost', port: 6379 },
) {
  return new Queue<ReportJobData, ReportResult>(QUEUE_NAME, { connection: redisOpts });
}
