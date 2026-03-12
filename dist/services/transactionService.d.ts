import { Transaction, CreateTransactionRequest, PaginatedResult, PaginationQuery } from '../types';
export declare function listTransactions(accountId: string, query: PaginationQuery & {
    typeCode?: string;
    from?: Date;
    to?: Date;
}): Promise<PaginatedResult<Transaction>>;
export declare function getTransaction(transactionId: string): Promise<Transaction | null>;
export declare function postTransaction(req: CreateTransactionRequest): Promise<Transaction>;
//# sourceMappingURL=transactionService.d.ts.map