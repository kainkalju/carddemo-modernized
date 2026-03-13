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
    dateOfBirth?: string;
    eftAccountId?: string;
    primaryCardholder: string;
    ficoCreditScore?: number;
    createdAt: Date;
    updatedAt: Date;
}
export declare function getCustomer(customerId: string): Promise<Customer | null>;
export declare function getCustomerByAccountId(accountId: string): Promise<Customer | null>;
export interface UpdateCustomerData {
    firstName?: string;
    middleName?: string;
    lastName?: string;
    addrLine1?: string;
    addrLine2?: string;
    addrLine3?: string;
    addrStateCode?: string;
    addrCountryCode?: string;
    addrZip?: string;
    phoneNum1?: string;
    phoneNum2?: string;
    eftAccountId?: string;
    ficoCreditScore?: number;
}
export declare function updateCustomer(customerId: string, data: UpdateCustomerData): Promise<Customer | null>;
//# sourceMappingURL=customerService.d.ts.map