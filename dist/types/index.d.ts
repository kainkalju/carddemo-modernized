import { Decimal } from 'decimal.js';
export type UserType = 'A' | 'U';
export interface User {
    id: number;
    userId: string;
    firstName: string;
    lastName: string;
    userType: UserType;
    createdAt: Date;
    updatedAt: Date;
}
export interface AuthPayload {
    userId: string;
    userType: UserType;
    iat?: number;
    exp?: number;
}
export interface Customer {
    id: number;
    customerId: string;
    firstName: string;
    middleName?: string;
    lastName: string;
    addrLine1?: string;
    addrLine2?: string;
    addrLine3?: string;
    addrStateCode?: string;
    addrCountryCode?: string;
    addrZip?: string;
    phoneNum1?: string;
    phoneNum2?: string;
    dateOfBirth?: Date;
    eftAccountId?: string;
    primaryCardholder: 'Y' | 'N';
    ficoCreditScore?: number;
    createdAt: Date;
    updatedAt: Date;
}
export type AccountStatus = 'A' | 'I';
export interface Account {
    id: number;
    accountId: string;
    activeStatus: AccountStatus;
    currentBalance: Decimal;
    creditLimit: Decimal;
    cashCreditLimit: Decimal;
    openDate?: Date;
    expiryDate?: Date;
    reissueDate?: Date;
    currCycleCredit: Decimal;
    currCycleDebit: Decimal;
    addrZip?: string;
    groupId?: string;
    createdAt: Date;
    updatedAt: Date;
}
export type CardStatus = 'A' | 'I';
export interface Card {
    id: number;
    cardNumLast4: string;
    cardNumHash: string;
    accountId: string;
    embossedName?: string;
    expiryDate?: Date;
    activeStatus: CardStatus;
    createdAt: Date;
    updatedAt: Date;
}
export type TransactionStatus = 'PENDING' | 'POSTED' | 'REJECTED';
export interface Transaction {
    id: number;
    transactionId: string;
    typeCode: string;
    categoryCode: number;
    source?: string;
    description?: string;
    amount: Decimal;
    merchantId?: number;
    merchantName?: string;
    merchantCity?: string;
    merchantZip?: string;
    cardNumHash: string;
    accountId: string;
    origTs: Date;
    procTs?: Date;
    status: TransactionStatus;
    rejectReason?: string;
    createdAt: Date;
}
export interface TransactionType {
    typeCode: string;
    description: string;
}
export interface TransactionCategory {
    typeCode: string;
    categoryCode: number;
    description: string;
}
export interface TransactionCategoryBalance {
    accountId: string;
    typeCode: string;
    categoryCode: number;
    balance: Decimal;
    updatedAt: Date;
}
export interface LoginRequest {
    userId: string;
    password: string;
}
export interface LoginResponse {
    token: string;
    user: Pick<User, 'userId' | 'firstName' | 'lastName' | 'userType'>;
}
export interface CreateTransactionRequest {
    cardNumHash: string;
    typeCode: string;
    categoryCode: number;
    amount: string;
    merchantName?: string;
    merchantCity?: string;
    merchantZip?: string;
    description?: string;
    source?: string;
}
export interface PaginationQuery {
    page?: number;
    limit?: number;
}
export interface PaginatedResult<T> {
    data: T[];
    total: number;
    page: number;
    limit: number;
    totalPages: number;
}
//# sourceMappingURL=index.d.ts.map