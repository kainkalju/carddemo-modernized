# ADR-005: decimal.js for all financial arithmetic

**Status**: Accepted
**Date**: 2024-03-01

## Context

COBOL uses **COMP-3 packed decimal** arithmetic with exact precision defined by the `PIC` clause:

```cobol
05  ACCT-CURR-BAL    PIC S9(10)V99.  * 10 integer digits, 2 decimal places
05  TRAN-AMT         PIC S9(09)V99.  * 9 integer digits, 2 decimal places
```

Arithmetic on these fields is exact — no floating-point rounding errors are possible because COBOL evaluates packed decimals with hardware-level precision.

JavaScript's native `number` type uses IEEE 754 double-precision floating-point. Classic example:
```javascript
0.1 + 0.2  // → 0.30000000000000004
```

For a credit card system handling millions of dollars, a rounding error of $0.00000000000004 per transaction accumulates to real money at scale and creates regulatory audit failures.

## Decision

All monetary values in the TypeScript codebase use **`decimal.js`** (`Decimal` type).

Rules:
1. Any value received from PostgreSQL `NUMERIC` columns is wrapped with `new Decimal(row.field)`.
2. All arithmetic is performed with `Decimal` methods: `.plus()`, `.minus()`, `.times()`, `.dividedBy()`.
3. Values stored to PostgreSQL are serialized via `.toString()` — PostgreSQL accepts the exact decimal string.
4. Values transmitted in JSON responses use Decimal's string serialization (e.g., `"125.50"`), never JavaScript `number`.
5. Tests use `Number(res.body.amount)` only after asserting the string format, to avoid float comparison issues.

## Consequences

**Positive:**
- Exact arithmetic for all monetary operations — matches COBOL COMP-3 behaviour.
- Interest calculation formula `balance × rate / 1200` produces the same result as CBACT04C.
- Credit limit check `currentBalance.lessThan(creditLimit.negated())` is exact.
- PostgreSQL `NUMERIC(10,2)` stores values with the same precision as `PIC S9(10)V99`.

**Negative / trade-offs:**
- `Decimal` objects are not JSON-serializable natively — routes must call `.toString()` on Decimal fields before returning JSON, or rely on `JSON.stringify` calling `.toJSON()` (which `decimal.js` supports via `.toJSON()` returning a string).
- TypeScript interfaces have `currentBalance: Decimal` while JSON clients receive `"currentBalance": "1234.56"` — clients must parse the string. This is documented in the OpenAPI schema (`type: string, format: decimal`).
- `new Decimal(value)` adds minor overhead vs. plain `number` — immaterial at the transaction volumes of a demonstration system.
