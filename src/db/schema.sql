-- ============================================================
-- CardDemo Modernized - PostgreSQL Schema
-- Migrated from COBOL VSAM copybooks (CSUSR01Y, CVCUS01Y,
-- CVACT01Y, CVACT02Y, CVACT03Y, CVTRA01-06Y)
-- ============================================================

-- Users (migrated from CSUSR01Y - SEC-USER-DATA, 80 bytes)
-- VSAM key: SEC-USR-ID (PIC X(08))
CREATE TABLE IF NOT EXISTS users (
    id            BIGSERIAL PRIMARY KEY,
    user_id       VARCHAR(8)  NOT NULL UNIQUE,     -- SEC-USR-ID
    first_name    VARCHAR(20) NOT NULL,             -- SEC-USR-FNAME
    last_name     VARCHAR(20) NOT NULL,             -- SEC-USR-LNAME
    password_hash VARCHAR(255) NOT NULL,            -- SEC-USR-PWD (hashed with bcrypt)
    user_type     CHAR(1)     NOT NULL              -- SEC-USR-TYPE: 'A'=Admin, 'U'=User
                  CHECK (user_type IN ('A', 'U')),
    created_at    TIMESTAMP   NOT NULL DEFAULT NOW(),
    updated_at    TIMESTAMP   NOT NULL DEFAULT NOW()
);

-- Customers (migrated from CVCUS01Y - CUSTOMER-RECORD, 500 bytes)
-- VSAM key: CUST-ID (PIC 9(09))
CREATE TABLE IF NOT EXISTS customers (
    id                  BIGSERIAL PRIMARY KEY,
    customer_id         DECIMAL(9)  NOT NULL UNIQUE,  -- CUST-ID
    first_name          VARCHAR(25) NOT NULL,          -- CUST-FIRST-NAME
    middle_name         VARCHAR(25),                   -- CUST-MIDDLE-NAME
    last_name           VARCHAR(25) NOT NULL,          -- CUST-LAST-NAME
    addr_line1          VARCHAR(50),                   -- CUST-ADDR-LINE-1
    addr_line2          VARCHAR(50),                   -- CUST-ADDR-LINE-2
    addr_line3          VARCHAR(50),                   -- CUST-ADDR-LINE-3
    addr_state_code     CHAR(2),                       -- CUST-ADDR-STATE-CD
    addr_country_code   CHAR(3),                       -- CUST-ADDR-COUNTRY-CD
    addr_zip            VARCHAR(10),                   -- CUST-ADDR-ZIP
    phone_num1          VARCHAR(15),                   -- CUST-PHONE-NUM-1
    phone_num2          VARCHAR(15),                   -- CUST-PHONE-NUM-2
    -- PCI-DSS: SSN stored as hash only; encrypt govt_id
    ssn_hash            VARCHAR(64),                   -- SHA-256(CUST-SSN)
    govt_id_encrypted   VARCHAR(512),                  -- AES-256(CUST-GOVT-ISSUED-ID)
    date_of_birth       DATE,                          -- CUST-DOB-YYYY-MM-DD
    eft_account_id      VARCHAR(10),                   -- CUST-EFT-ACCOUNT-ID
    primary_cardholder  CHAR(1)     DEFAULT 'Y'        -- CUST-PRI-CARD-HOLDER-IND
                        CHECK (primary_cardholder IN ('Y', 'N')),
    fico_credit_score   SMALLINT    CHECK (fico_credit_score BETWEEN 300 AND 850),
    created_at          TIMESTAMP   NOT NULL DEFAULT NOW(),
    updated_at          TIMESTAMP   NOT NULL DEFAULT NOW()
);

-- Accounts (migrated from CVACT01Y - ACCOUNT-RECORD, 300 bytes)
-- VSAM key: ACCT-ID (PIC 9(11)), AIX: ACCAIDX
CREATE TABLE IF NOT EXISTS accounts (
    id                  BIGSERIAL PRIMARY KEY,
    account_id          DECIMAL(11) NOT NULL UNIQUE,   -- ACCT-ID
    active_status       CHAR(1)     NOT NULL DEFAULT 'A' -- ACCT-ACTIVE-STATUS
                        CHECK (active_status IN ('A', 'I')),
    current_balance     NUMERIC(10,2) NOT NULL DEFAULT 0,   -- ACCT-CURR-BAL (S9(10)V99)
    credit_limit        NUMERIC(10,2) NOT NULL DEFAULT 0,   -- ACCT-CREDIT-LIMIT
    cash_credit_limit   NUMERIC(10,2) NOT NULL DEFAULT 0,   -- ACCT-CASH-CREDIT-LIMIT
    open_date           DATE,                               -- ACCT-OPEN-DATE
    expiry_date         DATE,                               -- ACCT-EXPIRAION-DATE (sic)
    reissue_date        DATE,                               -- ACCT-REISSUE-DATE
    curr_cycle_credit   NUMERIC(10,2) NOT NULL DEFAULT 0,   -- ACCT-CURR-CYC-CREDIT
    curr_cycle_debit    NUMERIC(10,2) NOT NULL DEFAULT 0,   -- ACCT-CURR-CYC-DEBIT
    addr_zip            VARCHAR(10),                        -- ACCT-ADDR-ZIP
    group_id            VARCHAR(10),                        -- ACCT-GROUP-ID
    created_at          TIMESTAMP   NOT NULL DEFAULT NOW(),
    updated_at          TIMESTAMP   NOT NULL DEFAULT NOW()
);

-- Cards (migrated from CVACT02Y - CARD-RECORD, 150 bytes)
-- VSAM key: CARD-NUM (PIC X(16)), AIX: CARDIDX
CREATE TABLE IF NOT EXISTS cards (
    id              BIGSERIAL PRIMARY KEY,
    card_num_last4  CHAR(4)     NOT NULL,              -- Last 4 of CARD-NUM (PCI-DSS)
    card_num_hash   VARCHAR(64) NOT NULL UNIQUE,       -- SHA-256(CARD-NUM) for lookups
    account_id      DECIMAL(11) NOT NULL,              -- CARD-ACCT-ID
    cvv_hash        VARCHAR(64),                       -- SHA-256(CARD-CVV-CD) - never store plaintext
    embossed_name   VARCHAR(50),                       -- CARD-EMBOSSED-NAME
    expiry_date     DATE,                              -- CARD-EXPIRAION-DATE (sic)
    active_status   CHAR(1)     NOT NULL DEFAULT 'A'   -- CARD-ACTIVE-STATUS
                    CHECK (active_status IN ('A', 'I')),
    created_at      TIMESTAMP   NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMP   NOT NULL DEFAULT NOW(),
    CONSTRAINT fk_cards_account FOREIGN KEY (account_id)
        REFERENCES accounts(account_id) ON DELETE RESTRICT
);

-- Card-Customer-Account cross reference (from CVACT03Y - CARD-XREF-RECORD, 50 bytes)
-- VSAM key: XREF-CARD-NUM (PIC X(16)), AIX: CARDAIX
CREATE TABLE IF NOT EXISTS card_xref (
    id           BIGSERIAL PRIMARY KEY,
    card_num_hash VARCHAR(64) NOT NULL,     -- SHA-256(XREF-CARD-NUM)
    customer_id  DECIMAL(9)  NOT NULL,      -- XREF-CUST-ID
    account_id   DECIMAL(11) NOT NULL,      -- XREF-ACCT-ID
    CONSTRAINT fk_xref_customer FOREIGN KEY (customer_id)
        REFERENCES customers(customer_id) ON DELETE RESTRICT,
    CONSTRAINT fk_xref_account FOREIGN KEY (account_id)
        REFERENCES accounts(account_id) ON DELETE RESTRICT,
    CONSTRAINT uq_xref UNIQUE (card_num_hash, customer_id, account_id)
);

-- Transaction types (from CVTRA03Y - TRAN-TYPE-RECORD, 60 bytes)
-- VSAM key: TRAN-TYPE (PIC X(02))
CREATE TABLE IF NOT EXISTS transaction_types (
    type_code   CHAR(2)     PRIMARY KEY,   -- TRAN-TYPE: '01'...'07'
    description VARCHAR(50) NOT NULL       -- TRAN-TYPE-DESC
);

-- Transaction categories (from CVTRA04Y - TRAN-CAT-RECORD, 60 bytes)
-- VSAM key: (TRAN-TYPE-CD, TRAN-CAT-CD)
CREATE TABLE IF NOT EXISTS transaction_categories (
    type_code       CHAR(2)  NOT NULL,     -- TRAN-TYPE-CD
    category_code   INT      NOT NULL,     -- TRAN-CAT-CD (PIC 9(04))
    description     VARCHAR(50) NOT NULL,  -- TRAN-CAT-TYPE-DESC
    PRIMARY KEY (type_code, category_code),
    CONSTRAINT fk_tcat_type FOREIGN KEY (type_code)
        REFERENCES transaction_types(type_code)
);

-- Disclosure groups (from CVTRA02Y - DIS-GROUP-RECORD, 50 bytes)
-- VSAM key: (DIS-ACCT-GROUP-ID, DIS-TRAN-TYPE-CD, DIS-TRAN-CAT-CD)
CREATE TABLE IF NOT EXISTS disclosure_groups (
    group_id        VARCHAR(10) NOT NULL,  -- DIS-ACCT-GROUP-ID
    type_code       CHAR(2)     NOT NULL,  -- DIS-TRAN-TYPE-CD
    category_code   INT         NOT NULL,  -- DIS-TRAN-CAT-CD
    interest_rate   NUMERIC(6,2) NOT NULL, -- DIS-INT-RATE (S9(04)V99)
    PRIMARY KEY (group_id, type_code, category_code),
    CONSTRAINT fk_disc_type FOREIGN KEY (type_code, category_code)
        REFERENCES transaction_categories(type_code, category_code)
);

-- Transactions (from CVTRA05Y / CVTRA06Y - DALYTRAN-RECORD, 350 bytes)
-- VSAM key: TRAN-ID (PIC X(16)), AIX: TRANAIDX (on account_id)
CREATE TABLE IF NOT EXISTS transactions (
    id              BIGSERIAL PRIMARY KEY,
    transaction_id  VARCHAR(16) NOT NULL UNIQUE,       -- TRAN-ID / DALYTRAN-ID
    type_code       CHAR(2)     NOT NULL,              -- TRAN-TYPE-CD
    category_code   INT         NOT NULL,              -- TRAN-CAT-CD
    source          VARCHAR(10),                       -- TRAN-SOURCE / DALYTRAN-SOURCE
    description     VARCHAR(100),                      -- TRAN-DESC / DALYTRAN-DESC
    amount          NUMERIC(9,2) NOT NULL,             -- TRAN-AMT S9(09)V99
    merchant_id     BIGINT,                            -- TRAN-MERCHANT-ID 9(09)
    merchant_name   VARCHAR(50),                       -- TRAN-MERCHANT-NAME
    merchant_city   VARCHAR(50),                       -- TRAN-MERCHANT-CITY
    merchant_zip    VARCHAR(10),                       -- TRAN-MERCHANT-ZIP
    card_num_hash   VARCHAR(64) NOT NULL,              -- SHA-256(TRAN-CARD-NUM)
    account_id      DECIMAL(11) NOT NULL,              -- denormalized from card_xref (AIX)
    orig_ts         TIMESTAMP   NOT NULL,              -- TRAN-ORIG-TS / DALYTRAN-ORIG-TS
    proc_ts         TIMESTAMP,                         -- TRAN-PROC-TS / DALYTRAN-PROC-TS
    status          VARCHAR(10) NOT NULL DEFAULT 'POSTED'
                    CHECK (status IN ('PENDING', 'POSTED', 'REJECTED')),
    reject_reason   VARCHAR(100),
    created_at      TIMESTAMP   NOT NULL DEFAULT NOW(),
    CONSTRAINT fk_txn_type FOREIGN KEY (type_code)
        REFERENCES transaction_types(type_code),
    CONSTRAINT fk_txn_account FOREIGN KEY (account_id)
        REFERENCES accounts(account_id)
);

-- Transaction category balances (from CVTRA01Y - TRAN-CAT-BAL-RECORD, 50 bytes)
-- VSAM key: (TRANCAT-ACCT-ID, TRANCAT-TYPE-CD, TRANCAT-CD)
CREATE TABLE IF NOT EXISTS transaction_category_balances (
    account_id      DECIMAL(11) NOT NULL,  -- TRANCAT-ACCT-ID
    type_code       CHAR(2)     NOT NULL,  -- TRANCAT-TYPE-CD
    category_code   INT         NOT NULL,  -- TRANCAT-CD
    balance         NUMERIC(9,2) NOT NULL DEFAULT 0, -- TRAN-CAT-BAL S9(09)V99
    updated_at      TIMESTAMP   NOT NULL DEFAULT NOW(),
    PRIMARY KEY (account_id, type_code, category_code),
    CONSTRAINT fk_catbal_account FOREIGN KEY (account_id)
        REFERENCES accounts(account_id),
    CONSTRAINT fk_catbal_type FOREIGN KEY (type_code, category_code)
        REFERENCES transaction_categories(type_code, category_code)
);

-- Audit log (PCI-DSS requirement: track all access to card/account data)
CREATE TABLE IF NOT EXISTS audit_logs (
    id            BIGSERIAL PRIMARY KEY,
    created_at    TIMESTAMP   NOT NULL DEFAULT NOW(),
    user_id       VARCHAR(8),
    action        VARCHAR(50) NOT NULL,
    resource_type VARCHAR(30),
    resource_id   VARCHAR(50),
    ip_address    VARCHAR(45),
    details       JSONB
);

-- ============================================================
-- Indexes (replacing VSAM AIX - Alternate Index paths)
-- ============================================================

-- Accounts
CREATE INDEX IF NOT EXISTS idx_accounts_group      ON accounts(group_id);
CREATE INDEX IF NOT EXISTS idx_accounts_status     ON accounts(active_status);

-- Cards (AIX: CARDIDX)
CREATE INDEX IF NOT EXISTS idx_cards_account       ON cards(account_id);
CREATE INDEX IF NOT EXISTS idx_cards_status        ON cards(active_status);

-- Card XREF (AIX: CARDAIX)
CREATE INDEX IF NOT EXISTS idx_xref_customer       ON card_xref(customer_id);
CREATE INDEX IF NOT EXISTS idx_xref_account        ON card_xref(account_id);

-- Transactions (AIX: TRANAIDX on account)
CREATE INDEX IF NOT EXISTS idx_txn_account_date    ON transactions(account_id, orig_ts DESC);
CREATE INDEX IF NOT EXISTS idx_txn_card            ON transactions(card_num_hash);
CREATE INDEX IF NOT EXISTS idx_txn_type            ON transactions(type_code);
CREATE INDEX IF NOT EXISTS idx_txn_status          ON transactions(status) WHERE status = 'PENDING';

-- Audit logs
CREATE INDEX IF NOT EXISTS idx_audit_user          ON audit_logs(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_resource      ON audit_logs(resource_type, resource_id);

-- ============================================================
-- Seed Data: Transaction types (from legacy TRANTYPE.VSAM)
-- ============================================================
INSERT INTO transaction_types (type_code, description) VALUES
    ('01', 'Purchase'),
    ('02', 'Payment'),
    ('03', 'Credit'),
    ('04', 'Authorization'),
    ('05', 'Refund'),
    ('06', 'Reversal'),
    ('07', 'Adjustment')
ON CONFLICT DO NOTHING;

-- Seed Data: Transaction categories (from legacy TRANCATG.VSAM)
INSERT INTO transaction_categories (type_code, category_code, description) VALUES
    ('01', 1001, 'Regular Sales Draft'),
    ('01', 1002, 'Cash Advance'),
    ('01', 1003, 'ATM Cash Advance'),
    ('01', 1004, 'Internet Purchase'),
    ('01', 1005, 'Phone/Mail Order'),
    ('02', 2001, 'Regular Payment'),
    ('02', 2002, 'Online Payment'),
    ('02', 2003, 'Autopay'),
    ('03', 3001, 'Merchant Credit'),
    ('03', 3002, 'Bank Credit Adjustment'),
    ('04', 4001, 'Pre-Authorization'),
    ('04', 4002, 'Final Authorization'),
    ('05', 5001, 'Merchant Refund'),
    ('05', 5002, 'Bank Refund'),
    ('06', 6001, 'Transaction Reversal'),
    ('07', 7001, 'Interest Amount'),
    ('07', 7002, 'Fee Adjustment'),
    ('07', 7003, 'Balance Adjustment')
ON CONFLICT DO NOTHING;

-- ============================================================
-- Authorization Module (Phase 3)
-- Replaces IMS HIDAM (PAUTSUM0/PAUTDTL1) + DB2 AUTHFRDS
-- Source: CIPAUSMY.cpy, CIPAUDTY.cpy
-- ============================================================

-- Authorization summaries (replaces IMS root segment PAUTSUM0)
-- Keyed by account_id; tracks cumulative approved/declined counts
CREATE TABLE IF NOT EXISTS authorization_summaries (
    id                  BIGSERIAL PRIMARY KEY,
    account_id          DECIMAL(11)  NOT NULL REFERENCES accounts(account_id),
    customer_id         DECIMAL(9),
    auth_status         CHAR(1)      NOT NULL DEFAULT 'A',  -- 'A'=active
    credit_limit        NUMERIC(9,2) NOT NULL DEFAULT 0,
    cash_limit          NUMERIC(9,2) NOT NULL DEFAULT 0,
    credit_balance      NUMERIC(9,2) NOT NULL DEFAULT 0,    -- running auth hold
    cash_balance        NUMERIC(9,2) NOT NULL DEFAULT 0,
    approved_auth_cnt   SMALLINT     NOT NULL DEFAULT 0,
    declined_auth_cnt   SMALLINT     NOT NULL DEFAULT 0,
    approved_auth_amt   NUMERIC(9,2) NOT NULL DEFAULT 0,
    declined_auth_amt   NUMERIC(9,2) NOT NULL DEFAULT 0,
    updated_at          TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_auth_summary_account ON authorization_summaries(account_id);

-- Authorization details (replaces IMS child segment PAUTDTL1 + DB2 AUTHFRDS)
-- Keyed by auth_date + auth_time + card_num_hash; stores per-transaction decision
CREATE TABLE IF NOT EXISTS authorization_details (
    id                  BIGSERIAL PRIMARY KEY,
    account_id          DECIMAL(11)  NOT NULL REFERENCES accounts(account_id),
    card_num_hash       VARCHAR(64)  NOT NULL,              -- SHA-256 of card number
    auth_date           CHAR(6)      NOT NULL,              -- YYMMDD
    auth_time           CHAR(6)      NOT NULL,              -- HHMMSS
    auth_type           VARCHAR(4),
    card_expiry_date    CHAR(4),                            -- MMYY
    message_type        VARCHAR(6),
    message_source      VARCHAR(6),
    auth_id_code        VARCHAR(6),                         -- issued on approval
    auth_resp_code      CHAR(2)      NOT NULL DEFAULT '00', -- '00'=approved
    auth_resp_reason    VARCHAR(4),                         -- 'I','A','C','F','M'
    processing_code     VARCHAR(6),
    transaction_amt     NUMERIC(10,2) NOT NULL,
    approved_amt        NUMERIC(10,2),
    merchant_category   VARCHAR(4),
    acquirer_country    CHAR(3),
    pos_entry_mode      SMALLINT,
    merchant_id         VARCHAR(15),
    merchant_name       VARCHAR(22),
    merchant_city       VARCHAR(13),
    merchant_state      CHAR(2),
    merchant_zip        VARCHAR(9),
    transaction_id      VARCHAR(15)  NOT NULL,
    match_status        CHAR(1)      NOT NULL DEFAULT 'P', -- P=pending,D=declined,E=expired,M=matched
    auth_fraud          CHAR(1),                           -- F=fraud,R=removed
    fraud_report_date   CHAR(8),                           -- YYYYMMDD
    created_at          TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_auth_detail_account  ON authorization_details(account_id);
CREATE INDEX IF NOT EXISTS idx_auth_detail_card     ON authorization_details(card_num_hash);
CREATE INDEX IF NOT EXISTS idx_auth_detail_txn      ON authorization_details(transaction_id);
CREATE INDEX IF NOT EXISTS idx_auth_detail_created  ON authorization_details(created_at);
CREATE INDEX IF NOT EXISTS idx_auth_detail_match    ON authorization_details(match_status);
