import { Worker, Queue } from 'bullmq';
export declare const QUEUE_NAME = "statement-generation";
export interface StatementJobData {
    date: string;
    accountId?: string;
}
export interface StatementLine {
    transactionId: string;
    description: string;
    amount: string;
    date: string;
}
export interface AccountStatement {
    accountId: string;
    customerName: string;
    addressLine1: string;
    addressLine2: string;
    currentBalance: string;
    ficoScore: number | null;
    statementDate: string;
    transactions: StatementLine[];
    totalExpenditure: string;
    textFormat: string;
    htmlFormat: string;
}
export interface StatementJobResult {
    date: string;
    accountsProcessed: number;
    statements: AccountStatement[];
    durationMs: number;
}
export declare function createStatementGenerationWorker(redisOpts?: {
    host: string;
    port: number;
}): Worker<StatementJobData, StatementJobResult, string>;
export declare function createStatementQueue(redisOpts?: {
    host: string;
    port: number;
}): Queue<StatementJobData, any, string, StatementJobData, any, string>;
//# sourceMappingURL=statementGeneration.d.ts.map