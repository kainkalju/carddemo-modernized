import { Worker, Queue } from 'bullmq';
export declare const QUEUE_NAME = "transaction-report";
export interface ReportJobData {
    from: string;
    to: string;
    accountId?: string;
    format?: 'text' | 'html';
}
export interface ReportLine {
    transactionId: string;
    accountId: string;
    customerName: string;
    typeCode: string;
    categoryCode: number;
    amount: string;
    origTs: string;
    status: string;
    merchantName?: string;
    description?: string;
}
export interface ReportResult {
    from: string;
    to: string;
    accountId?: string;
    count: number;
    totalDebit: string;
    totalCredit: string;
    lines: ReportLine[];
    text: string;
    html: string;
}
export declare function generateTransactionReport(data: ReportJobData): Promise<ReportResult>;
export declare function createTransactionReportWorker(redisOpts?: {
    host: string;
    port: number;
}): Worker<ReportJobData, ReportResult, string>;
export declare function createTransactionReportQueue(redisOpts?: {
    host: string;
    port: number;
}): Queue<ReportJobData, ReportResult, string, ReportJobData, ReportResult, string>;
//# sourceMappingURL=transactionReport.d.ts.map