import { Worker, Queue } from 'bullmq';
export declare const QUEUE_NAME = "transaction-posting";
export interface PostingJobData {
    date: string;
}
export interface PostingJobResult {
    date: string;
    posted: number;
    rejected: number;
    rejections: Array<{
        transactionId: string;
        reason: string;
    }>;
    durationMs: number;
}
export declare function createTransactionPostingWorker(redisOpts?: {
    host: string;
    port: number;
}): Worker<PostingJobData, PostingJobResult, string>;
export declare function createPostingQueue(redisOpts?: {
    host: string;
    port: number;
}): Queue<PostingJobData, any, string, PostingJobData, any, string>;
//# sourceMappingURL=transactionPosting.d.ts.map