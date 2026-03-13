"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
require("dotenv/config");
const express_1 = __importDefault(require("express"));
const helmet_1 = __importDefault(require("helmet"));
const cors_1 = __importDefault(require("cors"));
const pino_http_1 = __importDefault(require("pino-http"));
const pino_1 = __importDefault(require("pino"));
const path_1 = require("path");
const swagger_ui_express_1 = __importDefault(require("swagger-ui-express"));
const auth_1 = __importDefault(require("./api/routes/auth"));
const accounts_1 = __importDefault(require("./api/routes/accounts"));
const cards_1 = __importDefault(require("./api/routes/cards"));
const transactions_1 = __importDefault(require("./api/routes/transactions"));
const users_1 = __importDefault(require("./api/routes/users"));
const authorizations_1 = __importDefault(require("./api/routes/authorizations"));
const customers_1 = __importDefault(require("./api/routes/customers"));
const transactionTypes_1 = __importDefault(require("./api/routes/transactionTypes"));
const reports_1 = __importDefault(require("./api/routes/reports"));
const swagger_1 = require("./docs/swagger");
const rateLimit_1 = require("./api/middleware/rateLimit");
const logger = (0, pino_1.default)({ level: process.env.LOG_LEVEL || 'info' });
const app = (0, express_1.default)();
// Security headers (replaces RACF perimeter controls)
app.use((0, helmet_1.default)());
// CORS
app.use((0, cors_1.default)({
    origin: process.env.CORS_ORIGIN || '*',
    methods: ['GET', 'POST', 'PUT', 'DELETE'],
}));
// Request logging (replaces CICS logging)
app.use((0, pino_http_1.default)({ level: process.env.LOG_LEVEL || 'info' }));
// Body parsing
app.use(express_1.default.json());
// Global rate limit (safety net — excludes /health)
app.use(rateLimit_1.globalLimiter);
// Health check
app.get('/health', (_req, res) => res.json({ status: 'ok' }));
// Interactive terminal UI — static files (IBM 3270 emulator)
app.use(express_1.default.static((0, path_1.join)(__dirname, '../public')));
// OpenAPI docs (served in all envs; gate with NODE_ENV check if needed)
app.get('/api/docs.json', (_req, res) => res.json(swagger_1.swaggerSpec));
app.use('/api/docs', swagger_ui_express_1.default.serve, swagger_ui_express_1.default.setup(swagger_1.swaggerSpec));
// Routes (replaces CICS transaction definitions)
// CC00        → POST /api/auth/login
// CU00-CU03   → /api/users
// CAVW/CAUP   → /api/accounts
// CCLI/CCDL/CCUP → /api/cards
// CT00/CT01/CT02 → /api/transactions
// CPVS/CPVD   → /api/authorizations
// CVCUS01Y    → /api/customers        (Phase 6a)
// CTLI/CTTU   → /api/transaction-types (Phase 7)
// CR00/CBTRN03C → /api/reports        (Phase 6c)
app.use('/api/auth', rateLimit_1.authLimiter, auth_1.default);
app.use('/api/users', users_1.default);
app.use('/api/accounts', accounts_1.default);
app.use('/api/cards', cards_1.default);
app.use('/api/transactions', transactions_1.default);
app.use('/api/authorizations', authorizations_1.default);
app.use('/api/customers', customers_1.default);
app.use('/api/transaction-types', transactionTypes_1.default);
app.use('/api/reports', reports_1.default);
// 404 handler
app.use((_req, res) => {
    res.status(404).json({ error: 'NOT_FOUND' });
});
// Error handler — uses structured pino logging to match all other log output
app.use((err, _req, res, _next) => {
    logger.error({ err }, 'unhandled error');
    res.status(500).json({ error: 'INTERNAL_ERROR', message: err.message });
});
exports.default = app;
//# sourceMappingURL=app.js.map