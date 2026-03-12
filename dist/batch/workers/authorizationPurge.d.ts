import { Worker, Queue } from 'bullmq';
export interface PurgeJobData {
    expiryDays: number;
}
export interface PurgeJobResult {
    detailsDeleted: number;
    summariesDeleted: number;
    expiryDays: number;
}
export declare function createAuthorizationPurgeWorker(redisOpts: {
    host: string;
    port: number;
}): Worker<PurgeJobData, PurgeJobResult, string>;
export declare function createAuthorizationPurgeQueue(redisOpts: {
    host: string;
    port: number;
}): Queue<PurgeJobData, any, string, PurgeJobData, any, string>;
//# sourceMappingURL=authorizationPurge.d.ts.map