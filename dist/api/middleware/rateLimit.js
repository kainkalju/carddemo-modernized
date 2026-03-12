"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.globalLimiter = exports.writeLimiter = exports.authLimiter = void 0;
/**
 * Rate limiting middleware
 *
 * Replaces RACF lockout logic (COSGN00C) and provides API abuse prevention.
 * All limiters are disabled in test environments (NODE_ENV=test) so integration
 * tests are not affected by IP-based counting.
 */
const express_rate_limit_1 = __importDefault(require("express-rate-limit"));
const isTest = () => process.env.NODE_ENV === 'test';
/**
 * Auth limiter — tight window to protect against credential stuffing.
 * Replaces RACF lockout after repeated failed signon attempts (COSGN00C).
 */
exports.authLimiter = (0, express_rate_limit_1.default)({
    windowMs: 15 * 60 * 1000, // 15 minutes
    max: 20, // 20 attempts per IP per window
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: { error: 'TOO_MANY_REQUESTS' },
    skip: isTest,
});
/**
 * Write limiter — applied to mutating endpoints (POST transactions, PUT accounts/cards).
 * Protects against bulk fraudulent transaction posting.
 */
exports.writeLimiter = (0, express_rate_limit_1.default)({
    windowMs: 60 * 1000, // 1 minute
    max: 60, // 60 writes per IP per minute
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: { error: 'TOO_MANY_REQUESTS' },
    skip: isTest,
});
/**
 * Global API limiter — safety net applied to all routes.
 * Health check is excluded so uptime monitors are never throttled.
 */
exports.globalLimiter = (0, express_rate_limit_1.default)({
    windowMs: 60 * 1000, // 1 minute
    max: 300, // 300 req per IP per minute
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: { error: 'TOO_MANY_REQUESTS' },
    skip: (req) => isTest() || req.path === '/health',
});
//# sourceMappingURL=rateLimit.js.map