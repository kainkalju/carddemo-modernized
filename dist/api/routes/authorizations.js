"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const auth_1 = require("../middleware/auth");
const authorizationService_1 = require("../../services/authorizationService");
// ============================================================
// Authorization Routes (admin-only — replaces CICS admin screens)
// CPVS → GET /api/authorizations/summary/:accountId  (COPAUS0C)
// CPVD → GET /api/authorizations/:id                 (COPAUS1C)
//         PUT /api/authorizations/:id/fraud           (COPAUS2C)
//         GET /api/authorizations?accountId=          (list details)
// ============================================================
const router = (0, express_1.Router)();
// GET /api/authorizations/summary/:accountId — replaces CPVS/COPAUS0C screen
router.get('/summary/:accountId', auth_1.requireAuth, auth_1.requireAdmin, async (req, res) => {
    const summary = await (0, authorizationService_1.getAuthorizationSummary)(req.params.accountId);
    if (!summary) {
        return res.status(404).json({ error: 'SUMMARY_NOT_FOUND' });
    }
    res.json(summary);
});
// GET /api/authorizations?accountId=&limit=&offset= — list detail records
router.get('/', auth_1.requireAuth, auth_1.requireAdmin, async (req, res) => {
    const accountId = req.query.accountId;
    if (!accountId) {
        return res.status(400).json({ error: 'accountId query parameter required' });
    }
    const limit = Math.min(parseInt(req.query.limit || '50', 10), 200);
    const offset = parseInt(req.query.offset || '0', 10);
    const result = await (0, authorizationService_1.listAuthorizationDetails)(accountId, limit, offset);
    res.json(result);
});
// GET /api/authorizations/:id — replaces CPVD/COPAUS1C detail screen
router.get('/:id', auth_1.requireAuth, auth_1.requireAdmin, async (req, res) => {
    const id = parseInt(req.params.id, 10);
    if (isNaN(id)) {
        return res.status(400).json({ error: 'INVALID_ID' });
    }
    const detail = await (0, authorizationService_1.getAuthorizationDetail)(id);
    if (!detail) {
        return res.status(404).json({ error: 'DETAIL_NOT_FOUND' });
    }
    res.json(detail);
});
// PUT /api/authorizations/:id/fraud — replaces COPAUS2C fraud marking
// Body: { fraud: true | false }
router.put('/:id/fraud', auth_1.requireAuth, auth_1.requireAdmin, async (req, res) => {
    const id = parseInt(req.params.id, 10);
    if (isNaN(id)) {
        return res.status(400).json({ error: 'INVALID_ID' });
    }
    if (typeof req.body.fraud !== 'boolean') {
        return res.status(400).json({ error: 'Body must include { fraud: boolean }' });
    }
    const updated = await (0, authorizationService_1.markFraud)(id, req.body.fraud);
    if (!updated) {
        return res.status(404).json({ error: 'DETAIL_NOT_FOUND' });
    }
    res.json({ success: true, fraud: req.body.fraud });
});
exports.default = router;
//# sourceMappingURL=authorizations.js.map