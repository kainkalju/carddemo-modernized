import { Router } from 'express';
import { query, validationResult } from 'express-validator';
import { requireAuth } from '../middleware/auth';
import { generateTransactionReport } from '../../batch/workers/transactionReport';

// ============================================================
// Reports Routes
// Replaces CORPT00C (CICS CR00) + CBTRN03C JCL batch program
//
// GET /api/reports/transactions?from=&to=&accountId=&format=
//   Small date ranges: inline synchronous response
//   format=json  → JSON (default)
//   format=text  → plain text (CBTRN03C output)
//   format=html  → HTML table
// ============================================================

const router = Router();

/**
 * @swagger
 * /api/reports/transactions:
 *   get:
 *     summary: Generate transaction report for a date range (replaces CORPT00C/CBTRN03C)
 *     tags: [Reports]
 *     parameters:
 *       - in: query
 *         name: from
 *         required: true
 *         schema: { type: string, format: date }
 *         description: Start date YYYY-MM-DD
 *       - in: query
 *         name: to
 *         required: true
 *         schema: { type: string, format: date }
 *         description: End date YYYY-MM-DD (inclusive)
 *       - in: query
 *         name: accountId
 *         schema: { type: string }
 *         description: Optional account filter
 *       - in: query
 *         name: format
 *         schema: { type: string, enum: [json, text, html], default: json }
 *     responses:
 *       200:
 *         description: Transaction report
 *       400:
 *         $ref: '#/components/responses/BadRequest'
 *       401:
 *         $ref: '#/components/responses/Unauthorized'
 */
router.get('/transactions',
  requireAuth,
  query('from').isISO8601().toDate(),
  query('to').isISO8601().toDate(),
  query('accountId').optional().isString().trim(),
  query('format').optional().isIn(['json', 'text', 'html']),
  async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const from      = (req.query.from as unknown as Date).toISOString().slice(0, 10);
    const to        = (req.query.to   as unknown as Date).toISOString().slice(0, 10);
    const accountId = req.query.accountId as string | undefined;
    const format    = (req.query.format as string) || 'json';

    // Guard: max 93-day range to prevent runaway queries
    const daysDiff = (new Date(to).getTime() - new Date(from).getTime()) / 86_400_000;
    if (daysDiff < 0) {
      return res.status(400).json({ error: 'DATE_RANGE_INVALID', message: "'from' must be before 'to'" });
    }
    if (daysDiff > 93) {
      return res.status(400).json({ error: 'DATE_RANGE_TOO_LARGE', message: 'Maximum range is 93 days' });
    }

    try {
      const report = await generateTransactionReport({ from, to, accountId, format: format as any });

      if (format === 'text') {
        res.setHeader('Content-Type', 'text/plain; charset=utf-8');
        return res.send(report.text);
      }
      if (format === 'html') {
        res.setHeader('Content-Type', 'text/html; charset=utf-8');
        return res.send(report.html);
      }
      res.json(report);
    } catch (err) {
      res.status(500).json({ error: 'INTERNAL_ERROR' });
    }
  },
);

export default router;
