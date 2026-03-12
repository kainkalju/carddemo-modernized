# CardDemo Modernized

A complete TypeScript/Node.js rewrite of the [AWS CardDemo](https://github.com/aws-samples/aws-mainframe-modernization-carddemo) mainframe application — a credit card management system originally written in COBOL/CICS/VSAM/JCL running on z/OS.

This project demonstrates a **lift-and-shift + modernization** path: every business function from the original 44-program COBOL application is preserved, while the underlying technology is replaced with cloud-native equivalents.

---

## Architecture

```
┌─────────────────────────────────────────────────────────┐
│  HTTP Clients (browsers, POS terminals, mobile apps)    │
└────────────────────────┬────────────────────────────────┘
                         │ HTTPS / Bearer JWT
┌────────────────────────▼────────────────────────────────┐
│  Express.js REST API  (replaces CICS transaction server) │
│  ├── /api/auth          (CC00 — COSGN00C)                │
│  ├── /api/accounts      (CAVW/CAUP — COACTVWC/COACTUPC) │
│  ├── /api/cards         (CCLI/CCDL/CCUP — COCRD*)       │
│  ├── /api/transactions  (CT00/CT01/CT02 — COTRN*)        │
│  ├── /api/users         (CU00–CU03 — COUSR*)             │
│  └── /api/authorizations (CPVS/CPVD — COPAUS*)           │
└────────┬───────────────────────────────────┬────────────┘
         │                                   │
┌────────▼────────┐              ┌───────────▼──────────┐
│  PostgreSQL 16  │              │   Redis 7 + BullMQ   │
│  (replaces VSAM │              │   (replaces JCL batch │
│  + DB2)         │              │   scheduler + IBM MQ) │
└────────┬────────┘              └───────────┬──────────┘
         │                                   │
         └───────────────┬───────────────────┘
                         │
              ┌──────────▼──────────┐
              │  Batch Workers       │
              │  ├── transactionPosting (CBTRN02C) │
              │  ├── interestCalculation (CBACT04C)│
              │  ├── statementGeneration (CBSTM03A)│
              │  └── authorizationPurge (CBPAUP0C) │
              └─────────────────────┘
```

### COBOL → REST API Mapping

| CICS Tx | COBOL Program | REST Endpoint |
|---------|--------------|---------------|
| CC00 | COSGN00C | `POST /api/auth/login` |
| CAVW | COACTVWC | `GET /api/accounts/:id` |
| CAUP | COACTUPC | `PUT /api/accounts/:id` |
| CCLI | COCRDLIC | `GET /api/accounts/:id/cards` |
| CCDL | COCRDSLC | `GET /api/cards/:hash` |
| CCUP | COCRDUPC | `PUT /api/cards/:hash` |
| CT00 | COTRN00C | `GET /api/accounts/:id/transactions` |
| CT01 | COTRN01C | `GET /api/transactions/:id` |
| CT02 | COTRN02C | `POST /api/transactions` |
| CU00–CU03 | COUSR* | `/api/users` |
| CPVS | COPAUS0C | `GET /api/authorizations/summary/:accountId` |
| CPVD | COPAUS1C/2C | `GET/PUT /api/authorizations/:id` |

### Technology Replacements

| Legacy | Purpose | Replacement |
|--------|---------|-------------|
| CICS | Online transaction processing | Express.js REST API |
| VSAM KSDS | Indexed master files | PostgreSQL with B-tree indexes |
| DB2 | Relational reporting | PostgreSQL (single DB) |
| JCL batch | Nightly settlement jobs | BullMQ + Kubernetes CronJobs |
| RACF | Authentication/authorization | JWT + bcrypt |
| IBM MQ | Async authorization messages | BullMQ on Redis |
| ASSEMBLER utilities | Date, wait utilities | Node.js built-ins |

---

## Prerequisites

- **Node.js 20+** (LTS)
- **Docker & Docker Compose** v2
- **k6** (optional, for load tests) — [install guide](https://k6.io/docs/get-started/installation/)

---

## Quick Start (Docker Compose)

```bash
# 1. Clone and enter the project
git clone <repo-url>
cd carddemo-modernized

# 2. Configure environment
cp .env.example .env
# Edit .env and set JWT_SECRET and ENCRYPTION_KEY to random values for production

# 3. Start all services (API + PostgreSQL + Redis)
docker compose up --build

# 4. The API is now available:
#    REST API:   http://localhost:3000
#    Swagger UI: http://localhost:3000/api/docs
#    Health:     http://localhost:3000/health
```

The API container automatically runs `db:migrate` on startup to apply the schema.

---

## Development Setup (without Docker)

```bash
# 1. Start only the databases
docker compose up postgres redis -d

# 2. Install dependencies
npm ci

# 3. Configure environment
cp .env.example .env

# 4. Apply schema and seed development data
npm run db:migrate
npm run db:seed

# 5. Start the development server (hot-reload via ts-node-dev)
npm run dev
```

---

## Environment Variables

| Variable | Default | Description |
|----------|---------|-------------|
| `DB_HOST` | `localhost` | PostgreSQL host |
| `DB_PORT` | `5432` | PostgreSQL port |
| `DB_NAME` | `carddemo` | Database name |
| `DB_USER` | `carddemo` | Database user |
| `DB_PASSWORD` | `carddemo` | Database password |
| `DB_POOL_MAX` | `20` | Max PostgreSQL connections |
| `REDIS_HOST` | `localhost` | Redis host |
| `REDIS_PORT` | `6379` | Redis port |
| `JWT_SECRET` | *(required)* | JWT signing secret — **change in production** |
| `JWT_EXPIRES_IN` | `8h` | JWT token lifetime |
| `ENCRYPTION_KEY` | *(required)* | 64-char hex AES-256 key — **change in production** |
| `PORT` | `3000` | HTTP server port |
| `NODE_ENV` | `development` | `development` / `production` / `test` |
| `CORS_ORIGIN` | `*` | CORS allowed origins |
| `LOG_LEVEL` | `info` | Pino log level |

Generate secure values:
```bash
openssl rand -hex 32  # for JWT_SECRET
openssl rand -hex 32  # for ENCRYPTION_KEY
```

---

## Default Development Credentials

| User | Password | Role |
|------|----------|------|
| `ADMIN001` | `PASSWORD` | Admin |
| `USER0001` | `PASSWORD` | Regular user |

> **Warning:** Change these before deploying to any non-development environment.

---

## Running Tests

```bash
# Unit tests (55 tests, no database required)
npm test

# Integration tests (53 tests, requires PostgreSQL + Redis)
npm run test:integration
```

Integration tests automatically create and use a separate `carddemo_test` database. The test database is migrated and seeded in `globalSetup` before tests run.

---

## API Documentation

Interactive Swagger UI is served at **`http://localhost:3000/api/docs`**.

Raw OpenAPI 3.0 spec: **`http://localhost:3000/api/docs.json`**

---

## Batch Jobs

Four nightly batch jobs replace the original COBOL batch stream:

| Job | Replaces | Schedule | CLI |
|-----|---------|----------|-----|
| Transaction posting | POSTTRAN / CBTRN02C | 2AM daily | `npm run batch:post-transactions` |
| Interest calculation | INTCALC / CBACT04C | 3AM daily | `npm run batch:interest-calculation` |
| Statement generation | CREASTMT / CBSTM03A | 4AM daily | `npm run batch:statement-generation` |
| Authorization purge | CBPAUP0C / CBPAUP0J | 1AM Sunday | `npm run batch:authorization-purge` |

Kubernetes CronJob definitions are in `k8s/cronjobs.yaml`.

---

## Load Testing

### autocannon (quick CI-friendly benchmarks)

```bash
npm run bench:health    # Health endpoint — p99 < 50ms
npm run bench:login     # Login endpoint — p99 < 2000ms
npm run bench:account   # Account read — p99 < 100ms
```

### k6 (full scenario load tests)

Requires the `k6` binary installed separately.

```bash
npm run load:auth           # Auth flow — ramp to 50 VUs
npm run load:accounts       # Account reads — 100 VUs, p99 < 200ms
npm run load:transactions   # Transaction posting — 20 VUs, credit limit testing
npm run load:mixed          # 40% reads / 30% posts / 20% card reads / 10% txn lists
```

---

## Security

### PCI-DSS Compliance

- **Card numbers**: Stored as SHA-256 hash only (`card_num_hash`). Last 4 digits stored for display (`card_num_last4`). Raw PANs are never persisted. See [ADR-002](docs/adr/002-pci-card-number-hashing.md).
- **Sensitive fields**: SSNs and government IDs are encrypted with AES-256-CBC using `ENCRYPTION_KEY`.
- **Passwords**: bcrypt with cost factor 12.
- **Audit logging**: All card data access, account updates, and user management operations are logged to the `audit_logs` table.

### HTTP Security

- **Helmet** — sets CSP, HSTS, X-Frame-Options, and other security headers.
- **Rate limiting** — 20 auth attempts per 15 minutes per IP; 60 transaction writes per minute per IP; 300 API requests per minute per IP (global).
- **CORS** — configurable via `CORS_ORIGIN`.

---

## Architecture Decision Records

Key architectural decisions are documented in [`docs/adr/`](docs/adr/):

- [ADR-001](docs/adr/001-postgresql-replaces-vsam-db2.md): PostgreSQL replaces VSAM and DB2
- [ADR-002](docs/adr/002-pci-card-number-hashing.md): Card number SHA-256 hashing (PCI-DSS)
- [ADR-003](docs/adr/003-jwt-replaces-racf.md): JWT Bearer tokens replace RACF
- [ADR-004](docs/adr/004-bullmq-redis-for-batch-and-auth.md): BullMQ/Redis replaces JCL and IBM MQ
- [ADR-005](docs/adr/005-decimal-js-for-financial-arithmetic.md): decimal.js for exact monetary arithmetic

---

## Project Structure

```
carddemo-modernized/
├── src/
│   ├── api/
│   │   ├── middleware/        # auth, requireAdmin, rateLimit
│   │   └── routes/            # accounts, cards, transactions, auth, users, authorizations
│   ├── batch/
│   │   └── workers/           # transactionPosting, interestCalculation, statementGeneration, authorizationPurge
│   ├── db/
│   │   ├── schema.sql         # Full DDL (tables, indexes, seed data)
│   │   ├── migrate.ts         # CLI runner
│   │   └── pool.ts            # pg.Pool + migrate() export
│   ├── docs/
│   │   ├── openapi.base.yaml  # OpenAPI 3.0 base spec (servers, components, tags)
│   │   └── swagger.ts         # swagger-jsdoc assembly
│   ├── integrations/
│   │   └── queue/             # authConsumer.ts (BullMQ authorization worker)
│   ├── services/              # accountService, cardService, transactionService, authService, authorizationService
│   ├── types/                 # TypeScript interfaces (Account, Card, Transaction, User, …)
│   ├── app.ts                 # Express app factory
│   └── server.ts              # Entry point (migrate + listen)
├── tests/
│   ├── unit/                  # 55 Jest unit tests
│   └── integration/           # 53 Jest integration tests + helpers
├── load-tests/
│   ├── autocannon/            # Node.js benchmark scripts
│   └── k6/                    # k6 scenario scripts + utilities
├── k8s/                       # Kubernetes manifests (deployment, services, CronJobs)
├── docs/adr/                  # Architecture Decision Records
├── Dockerfile                 # Multi-stage build (builder + runtime)
├── docker-compose.yml         # Production-ready compose
├── docker-compose.override.yml # Local dev overrides (hot-reload)
└── .env.example               # Environment variable template
```
