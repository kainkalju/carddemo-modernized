import { Worker, Queue } from 'bullmq';
import { Decimal } from 'decimal.js';
import pool, { withTransaction } from '../../db/pool';
import { applyTransactionToAccount } from '../../services/accountService';

// Replaces CBTRN02C COBOL batch program + POSTTRAN JCL job
// Input: DALYTRAN.PS (sequential) → PostgreSQL daily_transactions (status=PENDING)
// Output: TRANSACT.VSAM.KSDS → PostgreSQL transactions (status=POSTED)
//         ACCTDATA.VSAM.KSDS → PostgreSQL accounts (balance updated)
//         TCATBALF.VSAM.KSDS → PostgreSQL transaction_category_balances

export const QUEUE_NAME = 'transaction-posting';

export interface PostingJobData {
  date: string; // YYYY-MM-DD
}

export interface PostingJobResult {
  date: string;
  posted: number;
  rejected: number;
  rejections: Array<{ transactionId: string; reason: string }>;
  durationMs: number;
}

export function createTransactionPostingWorker(redisOpts = { host: 'localhost', port: 6379 }) {
  const worker = new Worker<PostingJobData, PostingJobResult>(
    QUEUE_NAME,
    async (job) => {
      const startTime = Date.now();
      const { date } = job.data;
      console.log(`[POSTTRAN] Starting transaction posting for ${date}`);

      // Step 1: Read pending daily transactions
      // Replaces: READ DALYTRAN-FILE SEQUENTIALLY
      const pending = await pool.query(
        `SELECT * FROM transactions
         WHERE DATE(orig_ts) = $1 AND status = 'PENDING'
         ORDER BY orig_ts ASC`,
        [date]
      );

      console.log(`[POSTTRAN] Found ${pending.rows.length} pending transactions`);

      let posted = 0;
      const rejections: PostingJobResult['rejections'] = [];

      for (const row of pending.rows) {
        await job.updateProgress(Math.round((posted / pending.rows.length) * 100));

        try {
          await withTransaction(async (client) => {
            const amount   = new Decimal(row.amount);
            const accountId = String(row.account_id);

            // Step 2: Lock + read account (replaces: READ ACCOUNT-FILE RANDOM)
            const acctResult = await client.query(
              'SELECT * FROM accounts WHERE account_id = $1 FOR UPDATE',
              [accountId]
            );

            if (acctResult.rows.length === 0) {
              throw new Error('ACCOUNT_NOT_FOUND');
            }

            // Step 3: Apply balance (replaces: PERFORM UPDATE-ACCT-BALANCE)
            const updatedAcct = await applyTransactionToAccount(
              client, accountId, amount, row.type_code
            );

            // Replaces: business rule in CBTRN02C - credit limit check
            const isDebit = !['02','03','05'].includes(row.type_code);
            if (isDebit && updatedAcct.currentBalance.lessThan(updatedAcct.creditLimit.negated())) {
              throw new Error('CREDIT_LIMIT_EXCEEDED');
            }

            // Step 4: Mark transaction as POSTED (replaces: WRITE TRANSACT-FILE)
            await client.query(
              `UPDATE transactions
               SET status = 'POSTED', proc_ts = NOW()
               WHERE transaction_id = $1`,
              [row.transaction_id]
            );

            // Step 5: Upsert category balance (replaces: REWRITE TCATBALF RANDOM)
            await client.query(
              `INSERT INTO transaction_category_balances
                 (account_id, type_code, category_code, balance)
               VALUES ($1, $2, $3, $4)
               ON CONFLICT (account_id, type_code, category_code)
               DO UPDATE SET balance     = transaction_category_balances.balance + $4,
                             updated_at  = NOW()`,
              [accountId, row.type_code, row.category_code, amount.toString()]
            );
          });

          posted++;
        } catch (err: any) {
          const reason = err.message || 'UNKNOWN_ERROR';
          console.warn(`[POSTTRAN] Rejected ${row.transaction_id}: ${reason}`);

          // Write to DALYREJS equivalent: mark as REJECTED
          await pool.query(
            `UPDATE transactions
             SET status = 'REJECTED', reject_reason = $1
             WHERE transaction_id = $2`,
            [reason, row.transaction_id]
          );

          rejections.push({ transactionId: row.transaction_id, reason });
        }
      }

      const durationMs = Date.now() - startTime;
      console.log(
        `[POSTTRAN] Done: ${posted} posted, ${rejections.length} rejected in ${durationMs}ms`
      );

      return { date, posted, rejected: rejections.length, rejections, durationMs };
    },
    {
      connection: redisOpts,
      concurrency: 1, // Serial processing preserves COBOL sequential batch semantics
    }
  );

  worker.on('failed', (job, err) => {
    console.error(`[POSTTRAN] Job ${job?.id} failed:`, err.message);
  });

  return worker;
}

// Queue reference for submitting jobs
export function createPostingQueue(redisOpts = { host: 'localhost', port: 6379 }) {
  return new Queue<PostingJobData>(QUEUE_NAME, { connection: redisOpts });
}
