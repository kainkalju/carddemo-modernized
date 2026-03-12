"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.AUTH_QUEUE_NAME = void 0;
exports.createAuthConsumerWorker = createAuthConsumerWorker;
exports.createAuthQueue = createAuthQueue;
exports.submitAuthorizationRequest = submitAuthorizationRequest;
const bullmq_1 = require("bullmq");
const authorizationService_1 = require("../../services/authorizationService");
// ============================================================
// Authorization Queue Consumer
// Replaces IBM MQ trigger + COPAUA0C.cbl (CP00 transaction)
// Uses BullMQ on Redis (same infrastructure as batch jobs)
//
// Request job data maps to CCPAURQY.cpy fields.
// Response returned as BullMQ job result (CCPAURLY.cpy fields).
//
// COPAUA0C limit: 500 requests per trigger invocation.
// BullMQ concurrency: set to 500 equivalently.
// ============================================================
exports.AUTH_QUEUE_NAME = 'auth.requests';
function createAuthConsumerWorker(redisOpts) {
    return new bullmq_1.Worker(exports.AUTH_QUEUE_NAME, async (job) => {
        const result = await (0, authorizationService_1.processAuthorization)(job.data);
        const status = result.authRespCode === '00' ? 'APPROVED' : `DECLINED(${result.authRespReason})`;
        console.log(`[authConsumer] ${job.data.transactionId} → ${status}`);
        return result;
    }, {
        connection: redisOpts,
        concurrency: 500, // matches WS-REQSTS-PROCESS-LIMIT in COPAUA0C
    });
}
function createAuthQueue(redisOpts) {
    return new bullmq_1.Queue(exports.AUTH_QUEUE_NAME, { connection: redisOpts });
}
// Submit a single authorization request and await the result
async function submitAuthorizationRequest(redisOpts, request) {
    const queue = createAuthQueue(redisOpts);
    const events = new bullmq_1.QueueEvents(exports.AUTH_QUEUE_NAME, { connection: redisOpts });
    try {
        const job = await queue.add('authorize', request, {
            jobId: `auth-${request.transactionId}`,
            removeOnComplete: { count: 100 },
            removeOnFail: { count: 50 },
        });
        const result = await job.waitUntilFinished(events, 10_000);
        return result;
    }
    finally {
        await queue.close();
        await events.close();
    }
}
//# sourceMappingURL=authConsumer.js.map