# CardDemo Modernization — Implementation Plan

> Last updated: 2026-03-13
> Based on: full audit of legacy COBOL sources, diagrams, docs, and modernized codebase

---

## Project Status Overview

```
Phase 1 — Core API + DB        ████████████████████  COMPLETE
Phase 2 — Batch Jobs           ████████████████████  COMPLETE
Phase 3 — Authorizations       ████████████████████  COMPLETE
Phase 4 — OpenAPI + Load Tests ████████████████████  COMPLETE
Phase 5 — CI/CD                ████████░░░░░░░░░░░░  PARTIAL (CI ✅, CD ❌)
Phase 6 — Gap Closure          ████████████████████  COMPLETE ✅
Phase 7 — Optional Modules     ████████████████████  COMPLETE ✅
```

---

## Full Feature Parity Matrix

### Online (CICS → REST + Terminal UI)

| CICS TX | COBOL Program   | Function                     | REST API  | Terminal UI | Status        |
|---------|-----------------|------------------------------|-----------|-------------|---------------|
| CC00    | COSGN00C        | Signon                       | ✅        | ✅          | **Complete**  |
| CM00    | COMEN01C        | Main Menu                    | —         | ✅          | **Complete**  |
| CAVW    | COACTVWC        | Account View                 | ✅        | ✅          | **Complete**  |
| CAUP    | COACTUPC        | Account Update               | ✅        | ✅          | **Complete**  |
| CCLI    | COCRDLIC        | Credit Card List             | ✅        | ✅          | **Complete**  |
| CCDL    | COCRDSLC        | Credit Card View             | ✅        | ✅          | **Complete**  |
| CCUP    | COCRDUPC        | Credit Card Update           | ✅        | ✅          | **Complete**  |
| CT00    | COTRN00C        | Transaction List             | ✅        | ✅          | **Complete**  |
| CT01    | COTRN01C        | Transaction View             | ✅        | ✅          | **Complete**  |
| CT02    | COTRN02C        | Transaction Add              | ✅        | ✅          | **Complete**  |
| CB00    | COBIL00C        | Bill Payment                 | ✅        | ✅          | **Complete**  |
| CR00    | CORPT00C        | Transaction Reports          | ✅        | ✅          | **Complete** (Phase 6c) |
| CPVS    | COPAUS0C        | Auth Summary                 | ✅        | ✅          | **Complete**  |
| CPVD    | COPAUS1C        | Auth Details                 | ✅        | ✅          | **Complete** (Phase 6b) |
| CPVD    | COPAUS2C        | Auth Fraud Mark              | ✅        | ✅          | **Complete** (Phase 6b) |
| CP00    | COPAUA0C        | Auth Request Processor (MQ)  | ✅ BullMQ | —           | **Complete**  |
| CA00    | COADM01C        | Admin Menu                   | —         | ✅          | **Complete**  |
| CU00    | COUSR00C        | User List                    | ✅        | ✅          | **Complete**  |
| CU01    | COUSR01C        | User Add                     | ✅        | ✅          | **Complete**  |
| CU02    | COUSR02C        | User Update                  | ✅        | ✅          | **Complete**  |
| CU03    | COUSR03C        | User Delete                  | ✅        | ✅          | **Complete**  |
| CTLI    | COTRTLIC        | Tran Type List/Edit/Delete   | ✅        | ✅          | **Complete** (Phase 7a/7b) |
| CTTU    | COTRTUPC        | Tran Type Add/Edit           | ✅        | ✅          | **Complete** (Phase 7a/7b) |
| CCST    | COCUSVWC        | Customer View                | ✅        | ✅          | **Complete** (Phase 6a) |
| CCSU    | COCUSUPC        | Customer Update              | ✅        | ✅          | **Complete** (Phase 6a) |
| CDRD    | CODATE01        | System Date via MQ           | ❌        | —           | **N/A**¹      |
| CDRA    | COACCT01        | Account Inquiry via MQ       | ❌        | —           | **N/A**¹      |

> ¹ MQ request/response pattern is superseded by native REST — not required

### Batch (JCL → BullMQ Workers)

| JCL Job   | COBOL Program | Function                    | Worker File                 | Status       |
|-----------|---------------|-----------------------------|-----------------------------|--------------:|
| POSTTRAN  | CBTRN02C      | Transaction Posting         | transactionPosting.ts       | **Complete** |
| INTCALC   | CBACT04C      | Interest Calculation        | interestCalculation.ts      | **Complete** |
| CREASTMT  | CBSTM03A/B    | Statement Generation        | statementGeneration.ts      | **Complete** |
| CBPAUP0J  | CBPAUP0C      | Authorization Purge         | authorizationPurge.ts       | **Complete** |
| TRANREPT  | CBTRN03C      | Transaction Detail Report   | transactionReport.ts        | **Complete** (Phase 6c) |
| COMBTRAN  | SORT utility  | Combine Transaction Files   | ❌ Not needed²              | **N/A**      |
| —         | CBTRN01C      | Transaction Validator       | ⚠️ Implicit in posting      | **Implicit** |

> ² COMBTRAN merges sequential VSAM files — PostgreSQL handles this natively via queries

---

## What Is Complete (All Phases)

### Data Layer
- ✅ PostgreSQL schema: all 13 tables (users, customers, accounts, cards, card_xref,
  transactions, transaction_types, transaction_categories, disclosure_groups,
  transaction_category_balances, audit_logs, authorization_summaries, authorization_details)
- ✅ Connection pool (`src/db/pool.ts`), migrations, seed data
- ✅ PCI compliance: SHA-256 card number hashing, AES-256-CBC encryption
- ✅ JWT/bcrypt auth replacing RACF

### REST API (28 endpoints)
- ✅ POST /api/auth/login + GET /api/auth/me
- ✅ GET/PUT /api/accounts/:id + GET /api/accounts (admin list)
- ✅ GET /api/accounts/:id/cards + GET /api/accounts/:id/transactions
- ✅ GET/PUT /api/cards/:hash
- ✅ GET /api/transactions/:id + POST /api/transactions
- ✅ GET /api/transactions/types/list + GET /api/transactions/categories/list
- ✅ GET/POST/PUT/DELETE /api/users
- ✅ GET /api/authorizations/summary/:accountId
- ✅ GET /api/authorizations + GET /api/authorizations/:id
- ✅ PUT /api/authorizations/:id/fraud
- ✅ GET /api/customers/:customerId                       **(Phase 6a)**
- ✅ GET /api/customers/by-account/:accountId             **(Phase 6a)**
- ✅ PUT /api/customers/:customerId                       **(Phase 6a)**
- ✅ GET /api/transaction-types                           **(Phase 7)**
- ✅ POST /api/transaction-types                          **(Phase 7)**
- ✅ PUT /api/transaction-types/:typeCode                 **(Phase 7)**
- ✅ DELETE /api/transaction-types/:typeCode              **(Phase 7)**
- ✅ GET /api/transaction-types/:typeCode/categories      **(Phase 7)**
- ✅ GET /api/reports/transactions?from=&to=&format=      **(Phase 6c)**

### Batch Workers (5 workers + BullMQ)
- ✅ transactionPosting.ts (POSTTRAN → CBTRN02C)
- ✅ interestCalculation.ts (INTCALC → CBACT04C)
- ✅ statementGeneration.ts (CREASTMT → CBSTM03A/B)
- ✅ authorizationPurge.ts (CBPAUP0J → CBPAUP0C)
- ✅ transactionReport.ts (TRANREPT → CBTRN03C)             **(Phase 6c)**
- ✅ scheduler.ts — Docker Compose cron (replaces k8s/cronjobs.yaml)
- ✅ submitJob.ts CLI

### Terminal UI (24 screens)
- ✅ IBM 3270 green-phosphor emulation in vanilla JS
- ✅ screenSignin, screenMenu, screenAdminMenu (options 1-6)
- ✅ screenAccountView (F6=Customer), screenAccountUpdate
- ✅ screenCardList, screenCardView, screenCardUpdate
- ✅ screenTxnList, screenTxnView, screenTxnAdd (+ Bill Payment mode)
- ✅ screenTxnReports (CR00 — date range, format selector)             **(Phase 6c)**
- ✅ screenUserList, screenUserAdd, screenUserUpdate, screenUserDelete
- ✅ screenAuthSummary (F5→detail list)
- ✅ screenAuthDetailList, screenAuthDetail, screenAuthFraudConfirm    **(Phase 6b)**
- ✅ screenCustomerView, screenCustomerUpdate                           **(Phase 6a)**
- ✅ screenTranTypeList, screenTranTypeAddEdit                          **(Phase 7)**

### Infrastructure
- ✅ Docker multi-stage build + docker-compose.yml (4 services: api, batch-worker, postgres, redis)
- ✅ batch-worker Docker Compose service (replaces k8s/cronjobs.yaml for local deployments)
- ✅ GitHub Actions CI (build + unit tests + integration tests + Docker build)
- ✅ Swagger/OpenAPI docs (GET /api/docs) — all new routes annotated
- ✅ ADRs (5 architecture decision records)

---

## Remaining Work

### Phase 5 Completion — CI/CD Delivery *(partially started)*
**Goal**: Push Docker image to registry; deploy to staging automatically on `main` merge

| Task | File | Effort |
|------|------|--------|
| Add GHCR push step to ci.yml (on push to main) | .github/workflows/ci.yml | S |
| Add `.env.staging` template | .env.staging.example | S |
| Write k8s Deployment + Service manifests for API | k8s/deployment.yaml | M |
| Write k8s ConfigMap + Secret templates | k8s/config.yaml | S |
| Add release workflow (tag → production image) | .github/workflows/release.yml | M |

---

## Test Coverage

| Suite | Current | After Phase 5 |
|-------|---------|---------------|
| Unit tests | 55 | ~65 |
| Integration suites | 7 | 12 |
| Screens in terminal UI | 24 | 24 |
| REST endpoints | 28 | 28 |
| Batch workers | 5 | 5 |

---

## Notes on What Was Intentionally Omitted

| Legacy Component | Decision |
|-----------------|----------|
| CBTRN01C (Transaction Validator) | Validation logic folded into `transactionPosting.ts` — no separate pre-pass needed with PostgreSQL constraints |
| COMBTRAN (SORT utility) | VSAM file merging is irrelevant — PostgreSQL handles via queries |
| COBSWAIT (Wait utility) | JCL timing control — not applicable to Node.js |
| CSUTLDTC (Date validator) | Replaced by `express-validator` + JS Date APIs |
| CBEXPORT / CBIMPORT | Migration utilities — data already loaded into PostgreSQL via seed.ts |
| CDRD / CDRA (MQ inquiry) | MQ request/response pattern superseded by direct REST calls |
| ESDSRRDS, DEFGDG* JCLs | VSAM/GDG setup — no equivalent in PostgreSQL architecture |
| k8s/cronjobs.yaml | Kubernetes-only; Docker Compose users use `batch-worker` service + `scheduler.ts` |
