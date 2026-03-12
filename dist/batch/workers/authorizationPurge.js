"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.createAuthorizationPurgeWorker = createAuthorizationPurgeWorker;
exports.createAuthorizationPurgeQueue = createAuthorizationPurgeQueue;
const bullmq_1 = require("bullmq");
const pool_1 = __importDefault(require("../../db/pool"));
function createAuthorizationPurgeWorker(redisOpts) {
    return new bullmq_1.Worker('authorization-purge', async (job) => {
        const { expiryDays } = job.data;
        console.log(`[authorizationPurge] Starting purge — expiry threshold: ${expiryDays} days`);
        // Step 1: Delete expired detail records (replaces CBPAUP0C inner loop)
        const detailResult = await pool_1.default.query(`DELETE FROM authorization_details
         WHERE created_at < NOW() - ($1 || ' days')::INTERVAL`, [expiryDays]);
        const detailsDeleted = detailResult.rowCount ?? 0;
        // Step 2: Delete orphan summary rows (no remaining detail children)
        const summaryResult = await pool_1.default.query(`DELETE FROM authorization_summaries s
         WHERE NOT EXISTS (
           SELECT 1 FROM authorization_details d
           WHERE d.account_id = s.account_id
         )`);
        const summariesDeleted = summaryResult.rowCount ?? 0;
        console.log(`[authorizationPurge] Purge complete — ` +
            `${detailsDeleted} details deleted, ${summariesDeleted} summaries deleted`);
        return { detailsDeleted, summariesDeleted, expiryDays };
    }, { connection: redisOpts, concurrency: 1 });
}
function createAuthorizationPurgeQueue(redisOpts) {
    return new bullmq_1.Queue('authorization-purge', { connection: redisOpts });
}
//# sourceMappingURL=authorizationPurge.js.map