# ADR-003: JWT Bearer tokens replace RACF authentication

**Status**: Accepted
**Date**: 2024-03-01

## Context

The original system used **RACF** (Resource Access Control Facility) for authentication and authorization on z/OS:

- Users logged in via the CICS CC00 transaction (`COSGN00C.cbl`), which read the VSAM USRSEC file and validated credentials.
- Every COBOL program that required access control called RACF `ACEE` checks or used CICS resource profiles to gate transactions.
- Session state was maintained by CICS, which kept a COMMAREA associated with the terminal.

RACF is a z/OS-only facility. HTTP-based services require a portable, stateless authentication mechanism.

## Decision

Use **JWT (JSON Web Tokens)** with HS256 signing, issued at login (`POST /api/auth/login`), and validated by the `requireAuth` Express middleware on every protected route.

Token payload:
```json
{ "userId": "ADMIN001", "userType": "A", "iat": 1710000000, "exp": 1710028800 }
```

- `userId` maps to `SEC-USR-ID PIC X(08)` from CSUSR01Y.
- `userType` is `'A'` (admin) or `'U'` (regular user), mapping to `SEC-USR-TYPE`.
- Expiry is 8 hours (`JWT_EXPIRES_IN=8h`), matching a typical mainframe shift session.

Passwords are stored as **bcrypt** hashes (cost factor 12) in the `users` table, replacing the VSAM USRSEC file's plaintext or weakly-encoded password field.

The `requireAdmin` middleware checks `userType === 'A'` and corresponds to CICS transaction authorization profiles that were defined in RACF for admin-only programs (COUSR01C, COUSR02C, COUSR03C).

## Consequences

**Positive:**
- Stateless — no server-side session storage required; any API instance can validate any token.
- Standard HTTP Bearer token scheme; compatible with all HTTP clients and API gateways.
- `requireAuth` and `requireAdmin` replace distributed RACF checks with a single middleware layer.
- bcrypt provides strong password security with built-in work factor scaling.

**Negative / trade-offs:**
- Token revocation requires either short expiry or a server-side denylist. This implementation uses short expiry (8h) without a denylist. If a token is compromised, it remains valid until expiry.
- `JWT_SECRET` must be rotated out-of-band; rotation invalidates all active sessions.
- The CICS terminal-based session (COMMAREA) had natural idle timeout and terminal disconnect detection — JWT has neither; clients must handle token expiry gracefully.
