"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.QUEUE_NAME = void 0;
exports.createTransactionPostingWorker = createTransactionPostingWorker;
exports.createPostingQueue = createPostingQueue;
const bullmq_1 = require("bullmq");
const decimal_js_1 = require("decimal.js");
const pool_1 = __importStar(require("../../db/pool"));
const accountService_1 = require("../../services/accountService");
// Replaces CBTRN02C COBOL batch program + POSTTRAN JCL job
// Input: DALYTRAN.PS (sequential) → PostgreSQL daily_transactions (status=PENDING)
// Output: TRANSACT.VSAM.KSDS → PostgreSQL transactions (status=POSTED)
//         ACCTDATA.VSAM.KSDS → PostgreSQL accounts (balance updated)
//         TCATBALF.VSAM.KSDS → PostgreSQL transaction_category_balances
exports.QUEUE_NAME = 'transaction-posting';
function createTransactionPostingWorker(redisOpts = { host: 'localhost', port: 6379 }) {
    const worker = new bullmq_1.Worker(exports.QUEUE_NAME, async (job) => {
        const startTime = Date.now();
        const { date } = job.data;
        console.log(`[POSTTRAN] Starting transaction posting for ${date}`);
        // Step 1: Read pending daily transactions
        // Replaces: READ DALYTRAN-FILE SEQUENTIALLY
        const pending = await pool_1.default.query(`SELECT * FROM transactions
         WHERE DATE(orig_ts) = $1 AND status = 'PENDING'
         ORDER BY orig_ts ASC`, [date]);
        console.log(`[POSTTRAN] Found ${pending.rows.length} pending transactions`);
        let posted = 0;
        const rejections = [];
        for (const row of pending.rows) {
            await job.updateProgress(Math.round((posted / pending.rows.length) * 100));
            try {
                await (0, pool_1.withTransaction)(async (client) => {
                    const amount = new decimal_js_1.Decimal(row.amount);
                    const accountId = String(row.account_id);
                    // Step 2: Lock + read account (replaces: READ ACCOUNT-FILE RANDOM)
                    const acctResult = await client.query('SELECT * FROM accounts WHERE account_id = $1 FOR UPDATE', [accountId]);
                    if (acctResult.rows.length === 0) {
                        throw new Error('ACCOUNT_NOT_FOUND');
                    }
                    // Step 3: Apply balance (replaces: PERFORM UPDATE-ACCT-BALANCE)
                    const updatedAcct = await (0, accountService_1.applyTransactionToAccount)(client, accountId, amount, row.type_code);
                    // Replaces: business rule in CBTRN02C - credit limit check
                    const isDebit = !['02', '03', '05'].includes(row.type_code);
                    if (isDebit && updatedAcct.currentBalance.lessThan(updatedAcct.creditLimit.negated())) {
                        throw new Error('CREDIT_LIMIT_EXCEEDED');
                    }
                    // Step 4: Mark transaction as POSTED (replaces: WRITE TRANSACT-FILE)
                    await client.query(`UPDATE transactions
               SET status = 'POSTED', proc_ts = NOW()
               WHERE transaction_id = $1`, [row.transaction_id]);
                    // Step 5: Upsert category balance (replaces: REWRITE TCATBALF RANDOM)
                    await client.query(`INSERT INTO transaction_category_balances
                 (account_id, type_code, category_code, balance)
               VALUES ($1, $2, $3, $4)
               ON CONFLICT (account_id, type_code, category_code)
               DO UPDATE SET balance     = transaction_category_balances.balance + $4,
                             updated_at  = NOW()`, [accountId, row.type_code, row.category_code, amount.toString()]);
                });
                posted++;
            }
            catch (err) {
                const reason = err.message || 'UNKNOWN_ERROR';
                console.warn(`[POSTTRAN] Rejected ${row.transaction_id}: ${reason}`);
                // Write to DALYREJS equivalent: mark as REJECTED
                await pool_1.default.query(`UPDATE transactions
             SET status = 'REJECTED', reject_reason = $1
             WHERE transaction_id = $2`, [reason, row.transaction_id]);
                rejections.push({ transactionId: row.transaction_id, reason });
            }
        }
        const durationMs = Date.now() - startTime;
        console.log(`[POSTTRAN] Done: ${posted} posted, ${rejections.length} rejected in ${durationMs}ms`);
        return { date, posted, rejected: rejections.length, rejections, durationMs };
    }, {
        connection: redisOpts,
        concurrency: 1, // Serial processing preserves COBOL sequential batch semantics
    });
    worker.on('failed', (job, err) => {
        console.error(`[POSTTRAN] Job ${job?.id} failed:`, err.message);
    });
    return worker;
}
// Queue reference for submitting jobs
function createPostingQueue(redisOpts = { host: 'localhost', port: 6379 }) {
    return new bullmq_1.Queue(exports.QUEUE_NAME, { connection: redisOpts });
}
//# sourceMappingURL=transactionPosting.js.map