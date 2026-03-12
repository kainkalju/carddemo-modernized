# ADR-001: PostgreSQL replaces VSAM and DB2

**Status**: Accepted
**Date**: 2024-03-01

## Context

The original CardDemo system used two separate storage technologies:

- **VSAM KSDS** files for core operational data (accounts, cards, customers, transactions). Each VSAM file was accessed by COBOL programs via `READ FILE`, `WRITE FILE`, and `START/READ NEXT` operations. Random reads used the KSDS primary key; sequential processing used the alternate index (AIX) files.

- **DB2** (optional) for relational reporting queries and cross-program joins that VSAM's flat-file model could not express.

VSAM was designed for z/OS and has no portable cloud equivalent. Maintaining both VSAM and DB2 duplicated data governance concerns and required separate backup, space management, and AMS utilities.

## Decision

Use a single **PostgreSQL 16** database to replace both VSAM and DB2.

Each VSAM copybook maps directly to a PostgreSQL table:

| Copybook | VSAM File | PostgreSQL Table |
|----------|-----------|-----------------|
| CSUSR01Y | USRSEC    | users           |
| CVCUS01Y | CUSTDAT   | customers       |
| CVACT01Y | ACCTDAT   | accounts        |
| CVACT02Y | CARDDAT   | cards           |
| CVACT03Y | CARDAIX   | card_xref       |
| CVTRA06Y | TRANSACT  | transactions    |
| CVTRA01Y | TCATBALF  | transaction_category_balances |

VSAM KSDS primary key lookups become PostgreSQL primary key index scans.
VSAM AIX secondary lookups become PostgreSQL B-tree indexes (`card_num_hash`, `account_id`).
VSAM sequential BROWSE becomes a range-limited SQL `SELECT ... ORDER BY ... LIMIT/OFFSET`.

## Consequences

**Positive:**
- Single storage system eliminates DB duplication and the VSAM-to-DB2 sync layer.
- Full ACID transactions allow atomic multi-table updates (account + transaction + category balance) that required complex COBOL error handling with VSAM.
- SQL joins replace COBOL multi-file cross-reference logic (e.g., card → account lookup).
- PostgreSQL runs on Linux, Docker, managed cloud services (AWS RDS, Azure Database) — no z/OS dependency.
- Backups via `pg_dump`; replication via streaming replication — both simpler than VSAM IDCAMS or DB2 BACKUP.

**Negative / trade-offs:**
- PostgreSQL connection pooling required (`pg.Pool`) — VSAM had no connection concept.
- NUMERIC precision must be enforced at the application layer with `decimal.js` (see ADR-005).
- Large-volume sequential scans (interest calculation over all accounts) require explicit pagination or server-side cursors — VSAM's sequential READ NEXT was implicitly efficient.
