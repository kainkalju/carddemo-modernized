import { Worker, Queue, QueueEvents } from 'bullmq';
import { processAuthorization, AuthorizationRequest, AuthorizationResponse } from '../../services/authorizationService';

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

export const AUTH_QUEUE_NAME = 'auth.requests';

export type AuthJobData   = AuthorizationRequest;
export type AuthJobResult = AuthorizationResponse;

export function createAuthConsumerWorker(redisOpts: { host: string; port: number }) {
  return new Worker<AuthJobData, AuthJobResult>(
    AUTH_QUEUE_NAME,
    async (job) => {
      const result = await processAuthorization(job.data);
      const status = result.authRespCode === '00' ? 'APPROVED' : `DECLINED(${result.authRespReason})`;
      console.log(`[authConsumer] ${job.data.transactionId} → ${status}`);
      return result;
    },
    {
      connection:  redisOpts,
      concurrency: 500,  // matches WS-REQSTS-PROCESS-LIMIT in COPAUA0C
    },
  );
}

export function createAuthQueue(redisOpts: { host: string; port: number }) {
  return new Queue<AuthJobData, AuthJobResult>(AUTH_QUEUE_NAME, { connection: redisOpts });
}

// Submit a single authorization request and await the result
export async function submitAuthorizationRequest(
  redisOpts: { host: string; port: number },
  request:   AuthorizationRequest,
): Promise<AuthorizationResponse> {
  const queue  = createAuthQueue(redisOpts);
  const events = new QueueEvents(AUTH_QUEUE_NAME, { connection: redisOpts });

  try {
    const job = await queue.add('authorize', request, {
      jobId:            `auth-${request.transactionId}`,
      removeOnComplete: { count: 100 },
      removeOnFail:     { count: 50 },
    });
    const result = await job.waitUntilFinished(events, 10_000);
    return result as AuthorizationResponse;
  } finally {
    await queue.close();
    await events.close();
  }
}
