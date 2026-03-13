export interface TransactionType {
    typeCode: string;
    description: string;
}
export interface TransactionCategory {
    typeCode: string;
    categoryCode: number;
    description: string;
}
export declare function listTransactionTypes(): Promise<TransactionType[]>;
export declare function createTransactionType(typeCode: string, description: string): Promise<TransactionType>;
export declare function updateTransactionType(typeCode: string, description: string): Promise<TransactionType | null>;
export declare function deleteTransactionType(typeCode: string): Promise<{
    deleted: boolean;
    reason?: string;
}>;
export declare function listTransactionCategories(typeCode: string): Promise<TransactionCategory[]>;
//# sourceMappingURL=transactionTypeService.d.ts.map