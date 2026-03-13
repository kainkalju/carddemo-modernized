"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
require("dotenv/config");
const node_cron_1 = __importDefault(require("node-cron"));
const transactionPosting_1 = require("./workers/transactionPosting");
const interestCalculation_1 = require("./workers/interestCalculation");
const statementGeneration_1 = require("./workers/statementGeneration");
const authorizationPurge_1 = require("./workers/authorizationPurge");
const transactionReport_1 = require("./workers/transactionReport");
// Docker Compose equivalent of k8s/cronjobs.yaml
// Combines BullMQ workers (job consumers) + node-cron (job producers)
// Replaces Kubernetes CronJob resources for single-host / Compose deployments
//
// Schedule mirrors JCL batch window:
//   02:00 — POSTTRAN  (transaction-posting)
//   03:00 — INTCALC   (interest-calculation)
//   04:00 — CREASTMT  (statement-generation)
//   01:00 Sunday — CBPAUP0J (authorization-purge)
const redisOpts = {
    host: process.env.REDIS_HOST || 'localhost',
    port: parseInt(process.env.REDIS_PORT || '6379'),
};
function today() {
    return new Date().toISOString().split('T')[0];
}
// ── Start all BullMQ workers (consumers) ─────────────────────────────────────
const workers = [
    (0, transactionPosting_1.createTransactionPostingWorker)(redisOpts),
    (0, interestCalculation_1.createInterestCalculationWorker)(redisOpts),
    (0, statementGeneration_1.createStatementGenerationWorker)(redisOpts),
    (0, authorizationPurge_1.createAuthorizationPurgeWorker)(redisOpts),
    (0, transactionReport_1.createTransactionReportWorker)(redisOpts),
];
console.log('[batch-scheduler] All workers started — listening for jobs');
// ── Cron schedule (producers) ─────────────────────────────────────────────────
// POSTTRAN JCL — 2 AM daily
node_cron_1.default.schedule('0 2 * * *', async () => {
    const date = today();
    const queue = (0, transactionPosting_1.createPostingQueue)(redisOpts);
    try {
        const job = await queue.add('post-daily', { date }, {
            jobId: `posting-${date}`,
            removeOnComplete: true,
        });
        console.log(`[scheduler] transaction-posting submitted — job ${job.id} for ${date}`);
    }
    finally {
        await queue.close();
    }
});
// INTCALC JCL — 3 AM daily (runs after posting completes)
node_cron_1.default.schedule('0 3 * * *', async () => {
    const date = today();
    const queue = (0, interestCalculation_1.createInterestQueue)(redisOpts);
    try {
        const job = await queue.add('calc-interest', { date }, {
            jobId: `interest-${date}`,
            removeOnComplete: true,
        });
        console.log(`[scheduler] interest-calculation submitted — job ${job.id} for ${date}`);
    }
    finally {
        await queue.close();
    }
});
// CREASTMT JCL — 4 AM daily (runs after interest completes)
node_cron_1.default.schedule('0 4 * * *', async () => {
    const date = today();
    const queue = (0, statementGeneration_1.createStatementQueue)(redisOpts);
    try {
        const job = await queue.add('gen-statements', { date }, {
            jobId: `statements-${date}`,
            removeOnComplete: true,
        });
        console.log(`[scheduler] statement-generation submitted — job ${job.id} for ${date}`);
    }
    finally {
        await queue.close();
    }
});
// CBPAUP0J JCL — 1 AM every Sunday
node_cron_1.default.schedule('0 1 * * 0', async () => {
    const expiryDays = parseInt(process.env.AUTH_EXPIRY_DAYS || '90', 10);
    const queue = (0, authorizationPurge_1.createAuthorizationPurgeQueue)(redisOpts);
    try {
        const job = await queue.add('purge-auth', { expiryDays }, {
            jobId: `auth-purge-${today()}`,
            removeOnComplete: true,
        });
        console.log(`[scheduler] authorization-purge submitted — job ${job.id} (expiryDays=${expiryDays})`);
    }
    finally {
        await queue.close();
    }
});
// ── Graceful shutdown ─────────────────────────────────────────────────────────
async function shutdown(signal) {
    console.log(`[batch-scheduler] ${signal} — closing workers`);
    await Promise.all(workers.map(w => w.close()));
    process.exit(0);
}
process.on('SIGTERM', () => { void shutdown('SIGTERM'); });
process.on('SIGINT', () => { void shutdown('SIGINT'); });
//# sourceMappingURL=scheduler.js.map