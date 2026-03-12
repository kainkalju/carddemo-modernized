import { Worker, Queue } from 'bullmq';
import { Decimal } from 'decimal.js';
import { v4 as uuidv4 } from 'uuid';
import pool, { withTransaction } from '../../db/pool';

// Replaces CBACT04C COBOL batch program + INTCALC JCL job
//
// Algorithm (from CBACT04C lines 462-520):
//   For each (account, type, category) in transaction_category_balances:
//     monthly_interest = (category_balance * annual_rate_pct) / 1200
//   After all categories per account:
//     account.current_balance += total_interest
//     account.curr_cycle_credit = 0
//     account.curr_cycle_debit  = 0
//   Write interest charge as transaction record (type='07', cat=7001)
//
// Files replaced:
//   TCATBALF (VSAM sequential read)  → transaction_category_balances
//   XREFFILE (VSAM random read AIX)  → card_xref
//   DISCGRP  (VSAM random read)      → disclosure_groups
//   ACCTFILE (VSAM random read+write)→ accounts
//   TRANSACT (VSAM sequential write) → transactions

export const QUEUE_NAME = 'interest-calculation';

export interface InterestJobData {
  date: string; // YYYY-MM-DD
}

export interface InterestJobResult {
  date: string;
  accountsProcessed: number;
  totalInterestCharged: string;
  interestTransactions: number;
  durationMs: number;
}

export function createInterestCalculationWorker(redisOpts = { host: 'localhost', port: 6379 }) {
  const worker = new Worker<InterestJobData, InterestJobResult>(
    QUEUE_NAME,
    async (job) => {
      const startTime = Date.now();
      const { date } = job.data;
      console.log(`[INTCALC] Starting interest calculation for ${date}`);

      // Step 1: Fetch all distinct accounts in category balance table
      // Replaces: sequential read of TCATBAL-FILE ordered by account
      const accountsRes = await pool.query(
        `SELECT DISTINCT account_id FROM transaction_category_balances ORDER BY account_id`
      );

      let accountsProcessed = 0;
      let interestTransactions = 0;
      let totalInterestCharged = new Decimal(0);

      for (const accountRow of accountsRes.rows) {
        const accountId = String(accountRow.account_id);
        await job.updateProgress(Math.round((accountsProcessed / accountsRes.rows.length) * 100));

        const accountTotalInterest = await processAccountInterest(accountId, date);

        if (accountTotalInterest.gt(0)) {
          totalInterestCharged = totalInterestCharged.plus(accountTotalInterest);
          interestTransactions++;
        }
        accountsProcessed++;
      }

      const durationMs = Date.now() - startTime;
      console.log(
        `[INTCALC] Done: ${accountsProcessed} accounts, ` +
        `$${totalInterestCharged.toFixed(2)} total interest in ${durationMs}ms`
      );

      return {
        date,
        accountsProcessed,
        totalInterestCharged: totalInterestCharged.toFixed(2),
        interestTransactions,
        durationMs,
      };
    },
    { connection: redisOpts, concurrency: 1 }
  );

  worker.on('failed', (job, err) => {
    console.error(`[INTCALC] Job ${job?.id} failed:`, err.message);
  });

  return worker;
}

// Process all category interest for a single account
// Replaces: inner loop of CBACT04C (1000-TCATBALF-GET-NEXT through 1400-COMPUTE-FEES)
async function processAccountInterest(accountId: string, date: string): Promise<Decimal> {
  return withTransaction(async (client) => {
    // Get account record with lock (replaces: READ ACCOUNT-FILE RANDOM)
    const acctRes = await client.query(
      `SELECT a.*, x.card_num_hash
       FROM accounts a
       LEFT JOIN card_xref x ON x.account_id = a.account_id
       WHERE a.account_id = $1
       FOR UPDATE OF a`,
      [accountId]
    );

    if (acctRes.rows.length === 0) {
      console.warn(`[INTCALC] Account ${accountId} not found - skipping`);
      return new Decimal(0);
    }

    const account = acctRes.rows[0];
    const groupId = account.group_id || 'DEFAULT';
    const cardNumHash = account.card_num_hash;

    // Get all category balances for this account (replaces: sequential TCATBAL read)
    const catBalRes = await client.query(
      `SELECT tcb.*, dg.interest_rate
       FROM transaction_category_balances tcb
       LEFT JOIN disclosure_groups dg
         ON  dg.group_id      = $1
         AND dg.type_code     = tcb.type_code
         AND dg.category_code = tcb.category_code
       WHERE tcb.account_id = $2 AND tcb.balance > 0`,
      [groupId, accountId]
    );

    let totalInterest = new Decimal(0);

    for (const catRow of catBalRes.rows) {
      let rate = catRow.interest_rate != null
        ? new Decimal(catRow.interest_rate)
        : null;

      // Fall back to DEFAULT group (replaces: 1200-A-GET-DEFAULT-INT-RATE)
      if (rate === null) {
        const defRes = await client.query(
          `SELECT interest_rate FROM disclosure_groups
           WHERE group_id = 'DEFAULT' AND type_code = $1 AND category_code = $2`,
          [catRow.type_code, catRow.category_code]
        );
        rate = defRes.rows[0] ? new Decimal(defRes.rows[0].interest_rate) : new Decimal(0);
      }

      if (rate.eq(0)) continue;

      // Core formula from CBACT04C line 465:
      //   WS-MONTHLY-INT = (TRAN-CAT-BAL * DIS-INT-RATE) / 1200
      const balance        = new Decimal(catRow.balance);
      const monthlyInterest = balance.times(rate).dividedBy(1200).toDecimalPlaces(2);

      if (monthlyInterest.lte(0)) continue;

      totalInterest = totalInterest.plus(monthlyInterest);

      // Write interest transaction (replaces: 1300-B-WRITE-TX)
      const transId = uuidv4().replace(/-/g, '').substring(0, 16).toUpperCase();
      await client.query(
        `INSERT INTO transactions
           (transaction_id, type_code, category_code, source, description,
            amount, card_num_hash, account_id, orig_ts, proc_ts, status)
         VALUES ($1, '07', 7001, 'System', $2, $3, $4, $5, $6, $6, 'POSTED')`,
        [
          transId,
          `Int. for a/c ${accountId} cat ${catRow.type_code}/${catRow.category_code}`,
          monthlyInterest.toString(),
          cardNumHash || '',
          new Date(date),
        ]
      );
    }

    if (totalInterest.lte(0)) return new Decimal(0);

    // Update account: add interest, reset cycle totals (replaces: 1050-UPDATE-ACCOUNT)
    //   ADD WS-TOTAL-INT TO ACCT-CURR-BAL
    //   MOVE 0 TO ACCT-CURR-CYC-CREDIT / ACCT-CURR-CYC-DEBIT
    await client.query(
      `UPDATE accounts
       SET current_balance   = current_balance + $1,
           curr_cycle_credit = 0,
           curr_cycle_debit  = 0,
           updated_at        = NOW()
       WHERE account_id = $2`,
      [totalInterest.toString(), accountId]
    );

    console.log(`[INTCALC] Account ${accountId}: $${totalInterest.toFixed(2)} interest charged`);
    return totalInterest;
  });
}

export function createInterestQueue(redisOpts = { host: 'localhost', port: 6379 }) {
  return new Queue<InterestJobData>(QUEUE_NAME, { connection: redisOpts });
}
