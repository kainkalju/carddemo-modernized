import { Decimal } from 'decimal.js';

// ============================================================
// User types (from CSUSR01Y - SEC-USER-DATA)
// ============================================================
export type UserType = 'A' | 'U'; // Admin or User

export interface User {
  id: number;
  userId: string;       // SEC-USR-ID PIC X(08)
  firstName: string;    // SEC-USR-FNAME PIC X(20)
  lastName: string;     // SEC-USR-LNAME PIC X(20)
  userType: UserType;   // SEC-USR-TYPE
  createdAt: Date;
  updatedAt: Date;
}

export interface AuthPayload {
  userId: string;
  userType: UserType;
  iat?: number;
  exp?: number;
}

// ============================================================
// Customer types (from CVCUS01Y - CUSTOMER-RECORD)
// ============================================================
export interface Customer {
  id: number;
  customerId: string;       // CUST-ID PIC 9(09)
  firstName: string;        // CUST-FIRST-NAME PIC X(25)
  middleName?: string;      // CUST-MIDDLE-NAME PIC X(25)
  lastName: string;         // CUST-LAST-NAME PIC X(25)
  addrLine1?: string;       // CUST-ADDR-LINE-1 PIC X(50)
  addrLine2?: string;       // CUST-ADDR-LINE-2 PIC X(50)
  addrLine3?: string;       // CUST-ADDR-LINE-3 PIC X(50)
  addrStateCode?: string;   // CUST-ADDR-STATE-CD PIC X(02)
  addrCountryCode?: string; // CUST-ADDR-COUNTRY-CD PIC X(03)
  addrZip?: string;         // CUST-ADDR-ZIP PIC X(10)
  phoneNum1?: string;       // CUST-PHONE-NUM-1 PIC X(15)
  phoneNum2?: string;       // CUST-PHONE-NUM-2 PIC X(15)
  dateOfBirth?: Date;       // CUST-DOB-YYYY-MM-DD
  eftAccountId?: string;    // CUST-EFT-ACCOUNT-ID PIC X(10)
  primaryCardholder: 'Y' | 'N'; // CUST-PRI-CARD-HOLDER-IND
  ficoCreditScore?: number; // CUST-FICO-CREDIT-SCORE PIC 9(03)
  createdAt: Date;
  updatedAt: Date;
}

// ============================================================
// Account types (from CVACT01Y - ACCOUNT-RECORD)
// ============================================================
export type AccountStatus = 'A' | 'I'; // Active or Inactive

export interface Account {
  id: number;
  accountId: string;        // ACCT-ID PIC 9(11)
  activeStatus: AccountStatus; // ACCT-ACTIVE-STATUS
  currentBalance: Decimal;  // ACCT-CURR-BAL S9(10)V99
  creditLimit: Decimal;     // ACCT-CREDIT-LIMIT S9(10)V99
  cashCreditLimit: Decimal; // ACCT-CASH-CREDIT-LIMIT S9(10)V99
  openDate?: Date;          // ACCT-OPEN-DATE
  expiryDate?: Date;        // ACCT-EXPIRAION-DATE (sic in original)
  reissueDate?: Date;       // ACCT-REISSUE-DATE
  currCycleCredit: Decimal; // ACCT-CURR-CYC-CREDIT
  currCycleDebit: Decimal;  // ACCT-CURR-CYC-DEBIT
  addrZip?: string;         // ACCT-ADDR-ZIP PIC X(10)
  groupId?: string;         // ACCT-GROUP-ID PIC X(10)
  createdAt: Date;
  updatedAt: Date;
}

// ============================================================
// Card types (from CVACT02Y - CARD-RECORD)
// ============================================================
export type CardStatus = 'A' | 'I';

export interface Card {
  id: number;
  cardNumLast4: string;   // Last 4 digits of CARD-NUM (PCI-DSS compliant)
  cardNumHash: string;    // SHA-256(CARD-NUM) for lookup
  accountId: string;      // CARD-ACCT-ID PIC 9(11)
  embossedName?: string;  // CARD-EMBOSSED-NAME PIC X(50)
  expiryDate?: Date;      // CARD-EXPIRAION-DATE (sic)
  activeStatus: CardStatus; // CARD-ACTIVE-STATUS
  createdAt: Date;
  updatedAt: Date;
}

// ============================================================
// Transaction types (from CVTRA05Y/CVTRA06Y - DALYTRAN-RECORD)
// ============================================================
export type TransactionStatus = 'PENDING' | 'POSTED' | 'REJECTED';

export interface Transaction {
  id: number;
  transactionId: string;  // TRAN-ID PIC X(16)
  typeCode: string;        // TRAN-TYPE-CD PIC X(02)
  categoryCode: number;    // TRAN-CAT-CD PIC 9(04)
  source?: string;         // TRAN-SOURCE PIC X(10)
  description?: string;    // TRAN-DESC PIC X(100)
  amount: Decimal;         // TRAN-AMT S9(09)V99
  merchantId?: number;     // TRAN-MERCHANT-ID PIC 9(09)
  merchantName?: string;   // TRAN-MERCHANT-NAME PIC X(50)
  merchantCity?: string;   // TRAN-MERCHANT-CITY PIC X(50)
  merchantZip?: string;    // TRAN-MERCHANT-ZIP PIC X(10)
  cardNumHash: string;     // SHA-256(TRAN-CARD-NUM)
  accountId: string;       // denormalized for indexing
  origTs: Date;            // TRAN-ORIG-TS PIC X(26)
  procTs?: Date;           // TRAN-PROC-TS PIC X(26)
  status: TransactionStatus;
  rejectReason?: string;
  createdAt: Date;
}

export interface TransactionType {
  typeCode: string;        // TRAN-TYPE PIC X(02)
  description: string;     // TRAN-TYPE-DESC PIC X(50)
}

export interface TransactionCategory {
  typeCode: string;        // TRAN-TYPE-CD PIC X(02)
  categoryCode: number;    // TRAN-CAT-CD PIC 9(04)
  description: string;     // TRAN-CAT-TYPE-DESC PIC X(50)
}

export interface TransactionCategoryBalance {
  accountId: string;       // TRANCAT-ACCT-ID PIC 9(11)
  typeCode: string;        // TRANCAT-TYPE-CD PIC X(02)
  categoryCode: number;    // TRANCAT-CD PIC 9(04)
  balance: Decimal;        // TRAN-CAT-BAL S9(09)V99
  updatedAt: Date;
}

// ============================================================
// API request/response shapes
// ============================================================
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
  amount: string;  // string to preserve decimal precision from client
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
