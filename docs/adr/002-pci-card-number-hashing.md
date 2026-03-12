# ADR-002: PCI-DSS — Card numbers stored as SHA-256 hash only

**Status**: Accepted
**Date**: 2024-03-01

## Context

The original COBOL system stored the full 16-digit card number (`CARD-NUM PIC X(19)`) in plaintext in the VSAM CARDDAT file. On a z/OS mainframe behind a RACF security perimeter this was operationally acceptable; in a cloud environment it is a PCI-DSS violation.

PCI-DSS Requirement 3.3 prohibits storing sensitive authentication data after authorization. Requirement 3.4 requires that Primary Account Numbers (PANs) be rendered unreadable anywhere they are stored.

The system needs to:
1. Look up a card by card number (e.g., at point-of-sale authorization).
2. Display masked card data to cardholders (last 4 digits only).
3. Never expose the full PAN in logs, API responses, or error messages.

## Decision

The full PAN is **never stored**. The `cards` table stores:

- `card_num_hash VARCHAR(64)` — SHA-256 hex digest of the PAN. Used as the lookup key for all card operations. PAN lookups become hash lookups.
- `card_num_last4 CHAR(4)` — The last 4 digits. Displayed to cardholders for identification; non-sensitive per PCI-DSS.

Clients (POS terminals, the authorization queue, tests) must hash the PAN before sending it to the API. The hash function is `SHA-256(cardNum)` using Node.js `crypto.createHash('sha256')`.

The `card_num_hash` is used as the URL path parameter for card endpoints: `GET /api/cards/:cardNumHash`.

## Consequences

**Positive:**
- Full compliance with PCI-DSS Requirement 3.4 — the datastore contains no plaintext PANs.
- If the database is compromised, card numbers cannot be recovered from hashes (SHA-256 is preimage-resistant for 16-digit strings with proper salting in production).
- API logs never contain card numbers — only hashes.

**Negative / trade-offs:**
- The full PAN cannot be recovered from the database (intentional — irreversible by design).
- External tokenization services (Stripe, Braintree) cannot be used for the lookup path since the token is opaque; hashing is the lookup mechanism.
- Test fixtures must compute the SHA-256 hash of the test card number and use that in all test requests.
- In a production deployment, the hash should be salted with a per-card salt stored separately, or a HMAC-SHA256 keyed with the `ENCRYPTION_KEY`. The current implementation uses unsalted SHA-256, acceptable for a demonstration system.
