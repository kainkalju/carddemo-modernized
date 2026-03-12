/**
 * Auth limiter — tight window to protect against credential stuffing.
 * Replaces RACF lockout after repeated failed signon attempts (COSGN00C).
 */
export declare const authLimiter: import("express-rate-limit").RateLimitRequestHandler;
/**
 * Write limiter — applied to mutating endpoints (POST transactions, PUT accounts/cards).
 * Protects against bulk fraudulent transaction posting.
 */
export declare const writeLimiter: import("express-rate-limit").RateLimitRequestHandler;
/**
 * Global API limiter — safety net applied to all routes.
 * Health check is excluded so uptime monitors are never throttled.
 */
export declare const globalLimiter: import("express-rate-limit").RateLimitRequestHandler;
//# sourceMappingURL=rateLimit.d.ts.map