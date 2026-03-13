import 'dotenv/config';
import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import pinoHttp from 'pino-http';
import pino from 'pino';
import { join } from 'path';
import swaggerUi from 'swagger-ui-express';

import authRoutes            from './api/routes/auth';
import accountRoutes         from './api/routes/accounts';
import cardRoutes            from './api/routes/cards';
import transactionRoutes     from './api/routes/transactions';
import userRoutes            from './api/routes/users';
import authorizationRoutes   from './api/routes/authorizations';
import customerRoutes        from './api/routes/customers';
import transactionTypeRoutes from './api/routes/transactionTypes';
import reportRoutes          from './api/routes/reports';
import { swaggerSpec }       from './docs/swagger';
import { globalLimiter, authLimiter } from './api/middleware/rateLimit';

const logger = pino({ level: process.env.LOG_LEVEL || 'info' });

const app = express();

// Security headers (replaces RACF perimeter controls)
app.use(helmet());

// CORS
app.use(cors({
  origin: process.env.CORS_ORIGIN || '*',
  methods: ['GET', 'POST', 'PUT', 'DELETE'],
}));

// Request logging (replaces CICS logging)
app.use(pinoHttp({ level: process.env.LOG_LEVEL || 'info' }));

// Body parsing
app.use(express.json());

// Global rate limit (safety net — excludes /health)
app.use(globalLimiter);

// Health check
app.get('/health', (_req, res) => res.json({ status: 'ok' }));

// Interactive terminal UI — static files (IBM 3270 emulator)
app.use(express.static(join(__dirname, '../public')));

// OpenAPI docs (served in all envs; gate with NODE_ENV check if needed)
app.get('/api/docs.json', (_req, res) => res.json(swaggerSpec));
app.use('/api/docs', swaggerUi.serve, swaggerUi.setup(swaggerSpec));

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
app.use('/api/auth',              authLimiter, authRoutes);
app.use('/api/users',             userRoutes);
app.use('/api/accounts',          accountRoutes);
app.use('/api/cards',             cardRoutes);
app.use('/api/transactions',      transactionRoutes);
app.use('/api/authorizations',    authorizationRoutes);
app.use('/api/customers',         customerRoutes);
app.use('/api/transaction-types', transactionTypeRoutes);
app.use('/api/reports',           reportRoutes);

// 404 handler
app.use((_req, res) => {
  res.status(404).json({ error: 'NOT_FOUND' });
});

// Error handler — uses structured pino logging to match all other log output
app.use((err: Error, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  logger.error({ err }, 'unhandled error');
  res.status(500).json({ error: 'INTERNAL_ERROR', message: err.message });
});

export default app;
