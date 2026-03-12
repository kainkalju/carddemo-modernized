import { Worker, Queue } from 'bullmq';
export declare const QUEUE_NAME = "interest-calculation";
export interface InterestJobData {
    date: string;
}
export interface InterestJobResult {
    date: string;
    accountsProcessed: number;
    totalInterestCharged: string;
    interestTransactions: number;
    durationMs: number;
}
export declare function createInterestCalculationWorker(redisOpts?: {
    host: string;
    port: number;
}): Worker<InterestJobData, InterestJobResult, string>;
export declare function createInterestQueue(redisOpts?: {
    host: string;
    port: number;
}): Queue<InterestJobData, any, string, InterestJobData, any, string>;
//# sourceMappingURL=interestCalculation.d.ts.map