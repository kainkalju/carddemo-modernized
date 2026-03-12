import { Worker, Queue } from 'bullmq';
import pool from '../../db/pool';

// ============================================================
// Authorization Purge Worker
// Replaces CBPAUP0C.cbl + CBPAUP0J JCL
//
// CBPAUP0C logic:
//   - Reads all authorization summaries
//   - For each summary, deletes child details older than P-EXPIRY-DAYS
//   - If summary has no remaining children, deletes the summary row
//   - Counts deleted summaries and details for reporting
//
// Modern equivalent:
//   - DELETE FROM authorization_details WHERE created_at < NOW() - expiryDays
//   - DELETE summaries that have zero associated details
// ============================================================

export interface PurgeJobData {
  expiryDays: number;  // replaces P-EXPIRY-DAYS parameter
}

export interface PurgeJobResult {
  detailsDeleted:   number;
  summariesDeleted: number;
  expiryDays:       number;
}

export function createAuthorizationPurgeWorker(redisOpts: { host: string; port: number }) {
  return new Worker<PurgeJobData, PurgeJobResult>(
    'authorization-purge',
    async (job) => {
      const { expiryDays } = job.data;

      console.log(`[authorizationPurge] Starting purge — expiry threshold: ${expiryDays} days`);

      // Step 1: Delete expired detail records (replaces CBPAUP0C inner loop)
      const detailResult = await pool.query(
        `DELETE FROM authorization_details
         WHERE created_at < NOW() - ($1 || ' days')::INTERVAL`,
        [expiryDays],
      );
      const detailsDeleted = detailResult.rowCount ?? 0;

      // Step 2: Delete orphan summary rows (no remaining detail children)
      const summaryResult = await pool.query(
        `DELETE FROM authorization_summaries s
         WHERE NOT EXISTS (
           SELECT 1 FROM authorization_details d
           WHERE d.account_id = s.account_id
         )`,
      );
      const summariesDeleted = summaryResult.rowCount ?? 0;

      console.log(
        `[authorizationPurge] Purge complete — ` +
        `${detailsDeleted} details deleted, ${summariesDeleted} summaries deleted`,
      );

      return { detailsDeleted, summariesDeleted, expiryDays };
    },
    { connection: redisOpts, concurrency: 1 },
  );
}

export function createAuthorizationPurgeQueue(redisOpts: { host: string; port: number }) {
  return new Queue<PurgeJobData>('authorization-purge', { connection: redisOpts });
}
