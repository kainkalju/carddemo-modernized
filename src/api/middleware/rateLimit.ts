/**
 * Rate limiting middleware
 *
 * Replaces RACF lockout logic (COSGN00C) and provides API abuse prevention.
 * All limiters are disabled in test environments (NODE_ENV=test) so integration
 * tests are not affected by IP-based counting.
 */
import rateLimit from 'express-rate-limit';

const isTest = () => process.env.NODE_ENV === 'test';

/**
 * Auth limiter — tight window to protect against credential stuffing.
 * Replaces RACF lockout after repeated failed signon attempts (COSGN00C).
 */
export const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,  // 15 minutes
  max:      20,               // 20 attempts per IP per window
  standardHeaders: 'draft-7',
  legacyHeaders:   false,
  message:         { error: 'TOO_MANY_REQUESTS' },
  skip: isTest,
});

/**
 * Write limiter — applied to mutating endpoints (POST transactions, PUT accounts/cards).
 * Protects against bulk fraudulent transaction posting.
 */
export const writeLimiter = rateLimit({
  windowMs: 60 * 1000,  // 1 minute
  max:      60,          // 60 writes per IP per minute
  standardHeaders: 'draft-7',
  legacyHeaders:   false,
  message:         { error: 'TOO_MANY_REQUESTS' },
  skip: isTest,
});

/**
 * Global API limiter — safety net applied to all routes.
 * Health check is excluded so uptime monitors are never throttled.
 */
export const globalLimiter = rateLimit({
  windowMs: 60 * 1000,  // 1 minute
  max:      300,         // 300 req per IP per minute
  standardHeaders: 'draft-7',
  legacyHeaders:   false,
  message:         { error: 'TOO_MANY_REQUESTS' },
  skip: (req) => isTest() || req.path === '/health',
});
