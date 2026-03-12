import { Worker, Queue } from 'bullmq';
import { AuthorizationRequest, AuthorizationResponse } from '../../services/authorizationService';
export declare const AUTH_QUEUE_NAME = "auth.requests";
export type AuthJobData = AuthorizationRequest;
export type AuthJobResult = AuthorizationResponse;
export declare function createAuthConsumerWorker(redisOpts: {
    host: string;
    port: number;
}): Worker<AuthorizationRequest, AuthorizationResponse, string>;
export declare function createAuthQueue(redisOpts: {
    host: string;
    port: number;
}): Queue<AuthorizationRequest, AuthorizationResponse, string, AuthorizationRequest, AuthorizationResponse, string>;
export declare function submitAuthorizationRequest(redisOpts: {
    host: string;
    port: number;
}, request: AuthorizationRequest): Promise<AuthorizationResponse>;
//# sourceMappingURL=authConsumer.d.ts.map