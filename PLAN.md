# CardDemo Modernization — Implementation Plan

> Last updated: 2026-03-12
> Based on: full audit of legacy COBOL sources, diagrams, docs, and modernized codebase

---

## Project Status Overview

```
Phase 1 — Core API + DB        ████████████████████  COMPLETE
Phase 2 — Batch Jobs           ████████████████████  COMPLETE
Phase 3 — Authorizations       ████████████████████  COMPLETE
Phase 4 — OpenAPI + Load Tests ████████████████████  COMPLETE
Phase 5 — CI/CD                ████████░░░░░░░░░░░░  PARTIAL (CI ✅, CD ❌)
Phase 6 — Gap Closure          ░░░░░░░░░░░░░░░░░░░░  NOT STARTED
Phase 7 — Optional Modules     ░░░░░░░░░░░░░░░░░░░░  NOT STARTED
```

---

## Full Feature Parity Matrix

### Online (CICS → REST + Terminal UI)

| CICS TX | COBOL Program   | Function                     | REST API | Terminal UI | Status        |
|---------|-----------------|------------------------------|----------|-------------|---------------|
| CC00    | COSGN00C        | Signon                       | ✅       | ✅          | **Complete**  |
| CM00    | COMEN01C        | Main Menu                    | —        | ✅          | **Complete**  |
| CAVW    | COACTVWC        | Account View                 | ✅       | ✅          | **Complete**  |
| CAUP    | COACTUPC        | Account Update               | ✅       | ✅          | **Complete**  |
| CCLI    | COCRDLIC        | Credit Card List             | ✅       | ✅          | **Complete**  |
| CCDL    | COCRDSLC        | Credit Card View             | ✅       | ✅          | **Complete**  |
| CCUP    | COCRDUPC        | Credit Card Update           | ✅       | ✅          | **Complete**  |
| CT00    | COTRN00C        | Transaction List             | ✅       | ✅          | **Complete**  |
| CT01    | COTRN01C        | Transaction View             | ✅       | ✅          | **Complete**  |
| CT02    | COTRN02C        | Transaction Add              | ✅       | ✅          | **Complete**  |
| CB00    | COBIL00C        | Bill Payment                 | ✅       | ✅          | **Complete**  |
| CR00    | CORPT00C        | Transaction Reports          | ❌       | ❌          | **Missing**   |
| CPVS    | COPAUS0C        | Auth Summary                 | ✅       | ✅          | **Complete**  |
| CPVD    | COPAUS1C        | Auth Details                 | ✅       | ❌          | **API only**  |
| CPVD    | COPAUS2C        | Auth Fraud Mark              | ✅       | ❌          | **API only**  |
| CP00    | COPAUA0C        | Auth Request Processor (MQ)  | ✅ BullMQ| —           | **Complete**  |
| CA00    | COADM01C        | Admin Menu                   | —        | ✅          | **Complete**  |
| CU00    | COUSR00C        | User List                    | ✅       | ✅          | **Complete**  |
| CU01    | COUSR01C        | User Add                     | ✅       | ✅          | **Complete**  |
| CU02    | COUSR02C        | User Update                  | ✅       | ✅          | **Complete**  |
| CU03    | COUSR03C        | User Delete                  | ✅       | ✅          | **Complete**  |
| CTLI    | COTRTLIC        | Tran Type List/Edit/Delete   | ❌       | ❌          | **Optional**  |
| CTTU    | COTRTUPC        | Tran Type Add/Edit           | ❌       | ❌          | **Optional**  |
| CDRD    | CODATE01        | System Date via MQ           | ❌       | —           | **N/A**¹      |
| CDRA    | COACCT01        | Account Inquiry via MQ       | ❌       | —           | **N/A**¹      |
| —       | —               | Customer Management          | ❌       | ❌          | **Missing**²  |

> ¹ MQ request/response pattern is superseded by native REST — not required
> ² No dedicated CICS TX existed; customer data was read-only inside account screens

### Batch (JCL → BullMQ Workers)

| JCL Job   | COBOL Program | Function                    | Worker File                 | Status       |
|-----------|---------------|-----------------------------|-----------------------------|--------------|
| POSTTRAN  | CBTRN02C      | Transaction Posting         | transactionPosting.ts       | **Complete** |
| INTCALC   | CBACT04C      | Interest Calculation        | interestCalculation.ts      | **Complete** |
| CREASTMT  | CBSTM03A/B    | Statement Generation        | statementGeneration.ts      | **Complete** |
| CBPAUP0J  | CBPAUP0C      | Authorization Purge         | authorizationPurge.ts       | **Complete** |
| TRANREPT  | CBTRN03C      | Transaction Detail Report   | ❌ Missing                  | **Missing**  |
| COMBTRAN  | SORT utility  | Combine Transaction Files   | ❌ Not needed³              | **N/A**      |
| —         | CBTRN01C      | Transaction Validator       | ⚠️ Implicit in posting      | **Implicit** |

> ³ COMBTRAN merges sequential VSAM files — PostgreSQL handles this natively via queries

---

## What Is Complete (Phases 1–4)

### Data Layer
- ✅ PostgreSQL schema: all 13 tables (users, customers, accounts, cards, card_xref,
  transactions, transaction_types, transaction_categories, disclosure_groups,
  transaction_category_balances, audit_logs, authorization_summaries, authorization_details)
- ✅ Connection pool (`src/db/pool.ts`), migrations, seed data
- ✅ PCI compliance: SHA-256 card number hashing, AES-256-CBC encryption
- ✅ JWT/bcrypt auth replacing RACF

### REST API (19 endpoints)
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

### Batch Workers (4 workers + BullMQ)
- ✅ transactionPosting.ts (POSTTRAN → CBTRN02C)
- ✅ interestCalculation.ts (INTCALC → CBACT04C)
- ✅ statementGeneration.ts (CREASTMT → CBSTM03A/B)
- ✅ authorizationPurge.ts (CBPAUP0J → CBPAUP0C)
- ✅ submitJob.ts CLI, k8s/cronjobs.yaml (2 AM / 3 AM / 4 AM / Sunday 1 AM)

### Terminal UI (16 screens)
- ✅ IBM 3270 green-phosphor emulation in vanilla JS
- ✅ screenSignin, screenMenu, screenAdminMenu
- ✅ screenAccountView, screenAccountUpdate
- ✅ screenCardList, screenCardView, screenCardUpdate
- ✅ screenTxnList, screenTxnView, screenTxnAdd (+ Bill Payment mode)
- ✅ screenUserList, screenUserAdd, screenUserUpdate, screenUserDelete
- ✅ screenAuthSummary

### Infrastructure
- ✅ Docker multi-stage build + docker-compose.yml
- ✅ GitHub Actions CI (build + unit tests + integration tests + Docker build)
- ✅ Swagger/OpenAPI docs (GET /api/docs)
- ✅ ADRs (5 architecture decision records)

---

## What Is Missing

### GAP 1 — Customer Management API + UI
**Legacy source**: `CVCUS01Y` copybook → `customers` table (already in schema.sql)
**Problem**: `customers` table is populated by seed but has **zero API endpoints**.
The COBOL Account View screen (COACTVWC) joined account + customer data.
Our REST `GET /api/accounts/:id` returns only financial fields — customer name,
address, SSN, phone, date of birth are **invisible** to any API consumer.

Missing:
- `src/services/customerService.ts`
- `src/api/routes/customers.ts` with endpoints:
  - `GET /api/customers/:customerId`
  - `GET /api/accounts/:accountId/customer` (join through card_xref)
  - `PUT /api/customers/:customerId`
- Terminal UI: **screenCustomerView** + **screenCustomerUpdate**
- Integration tests: `tests/integration/customers.test.ts`

---

### GAP 2 — Transaction Reports (CR00 / CORPT00C → CBTRN03C)
**Legacy source**: `CORPT00C` is a CICS screen where users pick a date range and
submit a batch JCL job (TRANREPT → CBTRN03C) via the internal reader.
`CBTRN03C` scans transactions, enriches with account + customer data, generates
a paginated printed report with headers and totals.

Missing:
- `src/batch/workers/transactionReport.ts` — replaces CBTRN03C
  (query transactions by date range + account, enrich, format report as text/HTML)
- `GET /api/reports/transactions?from=&to=&accountId=` — triggers async report job
  or returns data synchronously for small ranges
- Terminal UI: **screenTxnReports** — date range picker → submits → shows status
- k8s/cronjobs.yaml: optional on-demand job entry
- Unit test: `tests/unit/transactionReport.test.ts`

---

### GAP 3 — Authorization Details + Fraud UI Screens
**Legacy source**: `COPAUS1C` (details screen), `COPAUS2C` (fraud marking)
REST API for both is **already complete** — only the terminal UI screens are missing.

Missing (UI only):
- `screenAuthDetails` (CPVD) — paginated details for a selected authorization;
  shows: card#, amount, merchant, date/time, approval code, response reason;
  F5 = Mark Fraud
- `screenAuthFraudConfirm` — Y/N confirmation before calling `PUT .../fraud`
- Wire "S" row selection in `screenAuthSummary` → navigate to `screenAuthDetails`
- Wire F5 in `screenAuthDetails` → navigate to `screenAuthFraudConfirm`

---

### GAP 4 — Transaction Type Management (CTLI/CTTU — optional DB2 module)
**Legacy source**: Admin Menu options 5 and 6 (CTLI, CTTU). Currently our Admin
Menu renders items 5 and 6 but they do nothing.
`transaction_types` and `transaction_categories` tables already exist in schema.sql
and are seeded with reference data.

Missing:
- `GET /api/transaction-types` — list all (CTLI browse)
- `POST /api/transaction-types` — add new (CTTU create)
- `PUT /api/transaction-types/:typeCode` — update description (CTTU edit / CTLI inline)
- `DELETE /api/transaction-types/:typeCode` — delete with referential check (CTLI delete)
- Terminal UI: **screenTranTypeList** + **screenTranTypeAddEdit**
- Integration tests: `tests/integration/transactionTypes.test.ts`

---

### GAP 5 — CI/CD Delivery Pipeline (Phase 5 — partially done)
**What exists**: `.github/workflows/ci.yml` — build + test + Docker build (no push)
**What's missing**:

- Docker image publish to registry (ECR or GHCR) on `main` branch push
- Staging deploy step (ECS, k8s, or Compose on EC2)
- Environment-specific configs: `.env.staging`, `.env.production`
- Secrets management (GitHub Actions → AWS Secrets Manager or GitHub Secrets)
- Helm chart or full k8s manifests (currently only `cronjobs.yaml`)
- Release tagging strategy (semver tags → production image)

---

## Recommended Phase Plan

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

### Phase 6 — Gap Closure *(highest priority — core parity)*
**Goal**: Complete the missing core features so the modernized app has 100% parity
with the legacy base application (excluding optional modules)

**6a — Customer Management** *(~1 day)*
1. `src/services/customerService.ts` — getCustomer, updateCustomer, getCustomerByAccountId
2. `src/api/routes/customers.ts` — 3 endpoints + swagger annotations
3. Extend `GET /api/accounts/:id` response to include customer fields
4. Terminal UI: `screenCustomerView` + `screenCustomerUpdate` (link from Account View F6)
5. `tests/integration/customers.test.ts`

**6b — Authorization Detail + Fraud UI** *(~0.5 day)*
1. `screenAuthDetails` in public/app.js — calls GET /api/authorizations/:id
2. `screenAuthFraudConfirm` in public/app.js — calls PUT /api/authorizations/:id/fraud
3. Wire "S" selection in screenAuthSummary → screenAuthDetails
4. Wire F5 in screenAuthDetails → screenAuthFraudConfirm

**6c — Transaction Reports** *(~1 day)*
1. `src/batch/workers/transactionReport.ts` — replaces CBTRN03C
   Query transactions + enrich with account/customer; output text + HTML
2. `GET /api/reports/transactions?accountId=&from=&to=&format=` endpoint
3. Terminal UI: `screenTxnReports` — from/to date inputs → submit → download link
4. `tests/unit/transactionReport.test.ts`

---

### Phase 7 — Optional Module: Transaction Type Management
**Goal**: Implement CTTU/CTLI as documented in the DB2 optional module README
Wire Admin Menu options 5 and 6

**7a — Transaction Type REST API** *(~0.5 day)*
1. `src/services/transactionTypeService.ts`
2. `src/api/routes/transactionTypes.ts` — CRUD + swagger
3. `tests/integration/transactionTypes.test.ts`

**7b — Transaction Type UI** *(~0.5 day)*
1. `screenTranTypeList` — paginated browse with S=select, D=delete, F7/F8 page
2. `screenTranTypeAddEdit` — add or edit form, Y/N confirm on save

---

## Priority Order

```
P0 (now)  — Phase 6b: Auth Details + Fraud UI   (30 min — REST API already done)
P1        — Phase 6a: Customer Management        (full feature gap)
P2        — Phase 6c: Transaction Reports        (last core parity gap)
P3        — Phase 5 completion: CD pipeline      (Phase 5 was planned next)
P4        — Phase 7: Transaction Type Mgmt       (optional module)
```

---

## Test Coverage Target

| Suite | Current | After Phase 6 |
|-------|---------|---------------|
| Unit tests | 55 | ~65 |
| Integration suites | 7 | 10 |
| Screens in terminal UI | 16 | 19 |
| REST endpoints | 19 | 25 |
| Batch workers | 4 | 5 |

---

## Notes on What Was Intentionally Omitted

| Legacy Component | Decision |
|-----------------|----------|
| CBTRN01C (Transaction Validator) | Validation logic folded into `transactionPosting.ts` — no separate pre-pass needed with PostgreSQL constraints |
| COMBTRAN (SORT utility) | VSAM file merging is irrelevant — PostgreSQL handles via queries |
| COBSWAIT (Wait utility) | JCL timing control — not applicable to Node.js/k8s |
| CSUTLDTC (Date validator) | Replaced by `express-validator` + JS Date APIs |
| CBEXPORT / CBIMPORT | Migration utilities — data already loaded into PostgreSQL via seed.ts |
| CDRD / CDRA (MQ inquiry) | MQ request/response pattern superseded by direct REST calls |
| ESDSRRDS, DEFGDG* JCLs | VSAM/GDG setup — no equivalent in PostgreSQL architecture |
