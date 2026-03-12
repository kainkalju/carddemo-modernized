export interface AuthorizationRequest {
    authDate: string;
    authTime: string;
    cardNum: string;
    authType: string;
    cardExpiryDate: string;
    messageType: string;
    messageSource: string;
    processingCode: string;
    transactionAmt: string;
    merchantCategoryCode: string;
    acquirerCountryCode: string;
    posEntryMode: number;
    merchantId: string;
    merchantName: string;
    merchantCity: string;
    merchantState: string;
    merchantZip: string;
    transactionId: string;
}
export interface AuthorizationResponse {
    cardNum: string;
    transactionId: string;
    authIdCode: string;
    authRespCode: string;
    authRespReason: string;
    approvedAmt: string;
}
export declare function processAuthorization(req: AuthorizationRequest): Promise<AuthorizationResponse>;
export declare function getAuthorizationSummary(accountId: string): Promise<any>;
export declare function listAuthorizationDetails(accountId: string, limit?: number, offset?: number): Promise<{
    data: any[];
    total: number;
    limit: number;
    offset: number;
}>;
export declare function getAuthorizationDetail(id: number): Promise<any>;
export declare function markFraud(id: number, fraud: boolean): Promise<boolean>;
//# sourceMappingURL=authorizationService.d.ts.map