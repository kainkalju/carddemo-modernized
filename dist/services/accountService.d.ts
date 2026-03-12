import { Decimal } from 'decimal.js';
import { PoolClient } from 'pg';
import { Account, PaginatedResult, PaginationQuery } from '../types';
export declare function getAccount(accountId: string): Promise<Account | null>;
export declare function listAccounts(query: PaginationQuery & {
    status?: string;
}): Promise<PaginatedResult<Account>>;
export declare function updateAccount(accountId: string, updates: Partial<Pick<Account, 'activeStatus' | 'creditLimit' | 'cashCreditLimit' | 'groupId' | 'addrZip'>>): Promise<Account | null>;
export declare function applyTransactionToAccount(client: PoolClient, accountId: string, amount: Decimal, typeCode: string): Promise<Account>;
//# sourceMappingURL=accountService.d.ts.map