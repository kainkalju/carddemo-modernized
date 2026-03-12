import { Card, PaginatedResult, PaginationQuery } from '../types';
export declare function listCardsByAccount(accountId: string, query: PaginationQuery): Promise<PaginatedResult<Card>>;
export declare function getCardByHash(cardNumHash: string): Promise<Card | null>;
export declare function updateCard(cardNumHash: string, updates: Partial<Pick<Card, 'activeStatus' | 'embossedName' | 'expiryDate'>>): Promise<Card | null>;
export declare function resolveCardAccount(cardNumHash: string): Promise<string | null>;
//# sourceMappingURL=cardService.d.ts.map