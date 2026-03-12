"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
require("dotenv/config");
const transactionPosting_1 = require("./workers/transactionPosting");
const interestCalculation_1 = require("./workers/interestCalculation");
const statementGeneration_1 = require("./workers/statementGeneration");
const authorizationPurge_1 = require("./workers/authorizationPurge");
// CLI entry point for submitting batch jobs
// Replaces JCL job submission to internal reader
//
// Usage:
//   node dist/batch/submitJob.js transaction-posting [YYYY-MM-DD]
//   node dist/batch/submitJob.js interest-calculation [YYYY-MM-DD]
//   node dist/batch/submitJob.js statement-generation [YYYY-MM-DD] [accountId?]
//   node dist/batch/submitJob.js authorization-purge [expiryDays?]
const [, , jobName, dateArg, accountIdArg] = process.argv;
const date = dateArg || new Date().toISOString().split('T')[0];
const redisOpts = {
    host: process.env.REDIS_HOST || 'localhost',
    port: parseInt(process.env.REDIS_PORT || '6379'),
};
(async () => {
    switch (jobName) {
        case 'transaction-posting': {
            const queue = (0, transactionPosting_1.createPostingQueue)(redisOpts);
            const job = await queue.add('post-daily', { date }, {
                jobId: `posting-${date}`,
                removeOnComplete: true,
            });
            console.log(`Submitted transaction-posting job ${job.id} for ${date}`);
            await queue.close();
            break;
        }
        case 'interest-calculation': {
            const queue = (0, interestCalculation_1.createInterestQueue)(redisOpts);
            const job = await queue.add('calc-interest', { date }, {
                jobId: `interest-${date}`,
                removeOnComplete: true,
            });
            console.log(`Submitted interest-calculation job ${job.id} for ${date}`);
            await queue.close();
            break;
        }
        case 'statement-generation': {
            const queue = (0, statementGeneration_1.createStatementQueue)(redisOpts);
            const payload = accountIdArg
                ? { date, accountId: accountIdArg }
                : { date };
            const job = await queue.add('gen-statements', payload, {
                jobId: `statements-${date}${accountIdArg ? `-${accountIdArg}` : ''}`,
                removeOnComplete: true,
            });
            console.log(`Submitted statement-generation job ${job.id} for ${date}`);
            await queue.close();
            break;
        }
        case 'authorization-purge': {
            const expiryDays = parseInt(dateArg || '90', 10); // dateArg reused as expiryDays param
            const queue = (0, authorizationPurge_1.createAuthorizationPurgeQueue)(redisOpts);
            const job = await queue.add('purge-auth', { expiryDays }, {
                jobId: `auth-purge-${new Date().toISOString().slice(0, 10)}`,
                removeOnComplete: true,
            });
            console.log(`Submitted authorization-purge job ${job.id} (expiryDays=${expiryDays})`);
            await queue.close();
            break;
        }
        default:
            console.error(`Unknown job: ${jobName}`);
            console.error('Available jobs: transaction-posting, interest-calculation, statement-generation, authorization-purge');
            process.exit(1);
    }
})();
//# sourceMappingURL=submitJob.js.map