import { Router, Request, Response } from 'express';
import { requireAuth, requireAdmin } from '../middleware/auth';
import {
  getAuthorizationSummary,
  listAuthorizationDetails,
  getAuthorizationDetail,
  markFraud,
} from '../../services/authorizationService';

// ============================================================
// Authorization Routes (admin-only — replaces CICS admin screens)
// CPVS → GET /api/authorizations/summary/:accountId  (COPAUS0C)
// CPVD → GET /api/authorizations/:id                 (COPAUS1C)
//         PUT /api/authorizations/:id/fraud           (COPAUS2C)
//         GET /api/authorizations?accountId=          (list details)
// ============================================================

const router = Router();

// GET /api/authorizations/summary/:accountId — replaces CPVS/COPAUS0C screen
router.get('/summary/:accountId', requireAuth, requireAdmin, async (req: Request, res: Response) => {
  const summary = await getAuthorizationSummary(req.params.accountId);
  if (!summary) {
    return res.status(404).json({ error: 'SUMMARY_NOT_FOUND' });
  }
  res.json(summary);
});

// GET /api/authorizations?accountId=&limit=&offset= — list detail records
router.get('/', requireAuth, requireAdmin, async (req: Request, res: Response) => {
  const accountId = req.query.accountId as string;
  if (!accountId) {
    return res.status(400).json({ error: 'accountId query parameter required' });
  }

  const limit  = Math.min(parseInt(req.query.limit  as string || '50', 10), 200);
  const offset = parseInt(req.query.offset as string || '0', 10);

  const result = await listAuthorizationDetails(accountId, limit, offset);
  res.json(result);
});

// GET /api/authorizations/:id — replaces CPVD/COPAUS1C detail screen
router.get('/:id', requireAuth, requireAdmin, async (req: Request, res: Response) => {
  const id = parseInt(req.params.id, 10);
  if (isNaN(id)) {
    return res.status(400).json({ error: 'INVALID_ID' });
  }

  const detail = await getAuthorizationDetail(id);
  if (!detail) {
    return res.status(404).json({ error: 'DETAIL_NOT_FOUND' });
  }

  res.json(detail);
});

// PUT /api/authorizations/:id/fraud — replaces COPAUS2C fraud marking
// Body: { fraud: true | false }
router.put('/:id/fraud', requireAuth, requireAdmin, async (req: Request, res: Response) => {
  const id = parseInt(req.params.id, 10);
  if (isNaN(id)) {
    return res.status(400).json({ error: 'INVALID_ID' });
  }

  if (typeof req.body.fraud !== 'boolean') {
    return res.status(400).json({ error: 'Body must include { fraud: boolean }' });
  }

  const updated = await markFraud(id, req.body.fraud);
  if (!updated) {
    return res.status(404).json({ error: 'DETAIL_NOT_FOUND' });
  }

  res.json({ success: true, fraud: req.body.fraud });
});

export default router;
