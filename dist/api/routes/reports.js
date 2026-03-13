"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const express_validator_1 = require("express-validator");
const auth_1 = require("../middleware/auth");
const transactionReport_1 = require("../../batch/workers/transactionReport");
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
const router = (0, express_1.Router)();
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
router.get('/transactions', auth_1.requireAuth, (0, express_validator_1.query)('from').isISO8601().toDate(), (0, express_validator_1.query)('to').isISO8601().toDate(), (0, express_validator_1.query)('accountId').optional().isString().trim(), (0, express_validator_1.query)('format').optional().isIn(['json', 'text', 'html']), async (req, res) => {
    const errors = (0, express_validator_1.validationResult)(req);
    if (!errors.isEmpty()) {
        return res.status(400).json({ errors: errors.array() });
    }
    const from = req.query.from.toISOString().slice(0, 10);
    const to = req.query.to.toISOString().slice(0, 10);
    const accountId = req.query.accountId;
    const format = req.query.format || 'json';
    // Guard: max 93-day range to prevent runaway queries
    const daysDiff = (new Date(to).getTime() - new Date(from).getTime()) / 86_400_000;
    if (daysDiff < 0) {
        return res.status(400).json({ error: 'DATE_RANGE_INVALID', message: "'from' must be before 'to'" });
    }
    if (daysDiff > 93) {
        return res.status(400).json({ error: 'DATE_RANGE_TOO_LARGE', message: 'Maximum range is 93 days' });
    }
    try {
        const report = await (0, transactionReport_1.generateTransactionReport)({ from, to, accountId, format: format });
        if (format === 'text') {
            res.setHeader('Content-Type', 'text/plain; charset=utf-8');
            return res.send(report.text);
        }
        if (format === 'html') {
            res.setHeader('Content-Type', 'text/html; charset=utf-8');
            return res.send(report.html);
        }
        res.json(report);
    }
    catch (err) {
        res.status(500).json({ error: 'INTERNAL_ERROR' });
    }
});
exports.default = router;
//# sourceMappingURL=reports.js.map