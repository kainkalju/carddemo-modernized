"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const express_validator_1 = require("express-validator");
const auth_1 = require("../middleware/auth");
const accountService_1 = require("../../services/accountService");
const cardService_1 = require("../../services/cardService");
const transactionService_1 = require("../../services/transactionService");
const pool_1 = __importDefault(require("../../db/pool"));
const router = (0, express_1.Router)();
/**
 * @swagger
 * /api/accounts/{accountId}:
 *   get:
 *     summary: Get account by ID (replaces COACTVWC / CAVW)
 *     tags: [Accounts]
 *     parameters:
 *       - in: path
 *         name: accountId
 *         required: true
 *         schema: { type: string }
 *     responses:
 *       200:
 *         description: Account details
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Account'
 *       401:
 *         $ref: '#/components/responses/Unauthorized'
 *       404:
 *         $ref: '#/components/responses/NotFound'
 *   put:
 *     summary: Update account fields (replaces COACTUPC / CAUP)
 *     tags: [Accounts]
 *     parameters:
 *       - in: path
 *         name: accountId
 *         required: true
 *         schema: { type: string }
 *     requestBody:
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               activeStatus:    { type: string, enum: [A, I] }
 *               creditLimit:     { type: string }
 *               cashCreditLimit: { type: string }
 *               groupId:         { type: string }
 *               addrZip:         { type: string }
 *     responses:
 *       200:
 *         description: Updated account
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Account'
 *       401:
 *         $ref: '#/components/responses/Unauthorized'
 *       403:
 *         $ref: '#/components/responses/Forbidden'
 *       404:
 *         $ref: '#/components/responses/NotFound'
 * /api/accounts:
 *   get:
 *     summary: List accounts with pagination (admin only)
 *     tags: [Accounts]
 *     parameters:
 *       - in: query
 *         name: status
 *         schema: { type: string, enum: [A, I] }
 *       - in: query
 *         name: page
 *         schema: { type: integer, default: 1 }
 *       - in: query
 *         name: limit
 *         schema: { type: integer, default: 10, maximum: 100 }
 *     responses:
 *       200:
 *         description: Paginated account list
 *       403:
 *         $ref: '#/components/responses/Forbidden'
 * /api/accounts/{accountId}/cards:
 *   get:
 *     summary: List cards for an account (replaces COCRDLIC / CCLI)
 *     tags: [Accounts]
 *     parameters:
 *       - in: path
 *         name: accountId
 *         required: true
 *         schema: { type: string }
 *     responses:
 *       200:
 *         description: Paginated card list
 * /api/accounts/{accountId}/transactions:
 *   get:
 *     summary: List transactions for an account (replaces COTRN00C / CT00)
 *     tags: [Accounts]
 *     parameters:
 *       - in: path
 *         name: accountId
 *         required: true
 *         schema: { type: string }
 *       - in: query
 *         name: typeCode
 *         schema: { type: string }
 *       - in: query
 *         name: from
 *         schema: { type: string, format: date }
 *       - in: query
 *         name: to
 *         schema: { type: string, format: date }
 *       - in: query
 *         name: limit
 *         schema: { type: integer, default: 20 }
 *     responses:
 *       200:
 *         description: Paginated transaction list
 */
// CAVW - Account View (replaces COACTVWC)
// Regular users can only see their own account
router.get('/:accountId', auth_1.requireAuth, async (req, res) => {
    const account = await (0, accountService_1.getAccount)(req.params.accountId);
    if (!account) {
        return res.status(404).json({ error: 'ACCOUNT_NOT_FOUND' });
    }
    // Regular users restricted to their own account
    if (req.user?.userType === 'U') {
        await (0, auth_1.auditLog)(pool_1.default, req, 'VIEW_ACCOUNT', 'account', req.params.accountId);
    }
    res.json(account);
});
// List accounts (Admin only - no direct CICS equivalent, admin function)
router.get('/', auth_1.requireAuth, auth_1.requireAdmin, (0, express_validator_1.query)('status').optional().isIn(['A', 'I']), (0, express_validator_1.query)('page').optional().isInt({ min: 1 }), (0, express_validator_1.query)('limit').optional().isInt({ min: 1, max: 100 }), async (req, res) => {
    const errors = (0, express_validator_1.validationResult)(req);
    if (!errors.isEmpty()) {
        return res.status(400).json({ errors: errors.array() });
    }
    const result = await (0, accountService_1.listAccounts)({
        page: parseInt(req.query.page) || 1,
        limit: parseInt(req.query.limit) || 10,
        status: req.query.status,
    });
    res.json(result);
});
// CAUP - Account Update (replaces COACTUPC)
router.put('/:accountId', auth_1.requireAuth, (0, express_validator_1.body)('activeStatus').optional().isIn(['A', 'I']), (0, express_validator_1.body)('creditLimit').optional().isDecimal(), (0, express_validator_1.body)('cashCreditLimit').optional().isDecimal(), (0, express_validator_1.body)('groupId').optional().isString().trim(), (0, express_validator_1.body)('addrZip').optional().isString().trim(), async (req, res) => {
    const errors = (0, express_validator_1.validationResult)(req);
    if (!errors.isEmpty()) {
        return res.status(400).json({ errors: errors.array() });
    }
    // Only admins can update credit limit
    if (req.body.creditLimit && req.user?.userType !== 'A') {
        return res.status(403).json({ error: 'FORBIDDEN' });
    }
    try {
        const updated = await (0, accountService_1.updateAccount)(req.params.accountId, req.body);
        if (!updated) {
            return res.status(404).json({ error: 'ACCOUNT_NOT_FOUND' });
        }
        await (0, auth_1.auditLog)(pool_1.default, req, 'UPDATE_ACCOUNT', 'account', req.params.accountId, req.body);
        res.json(updated);
    }
    catch (err) {
        res.status(500).json({ error: 'INTERNAL_ERROR' });
    }
});
// CCLI - Credit Card List for an account (replaces COCRDLIC)
router.get('/:accountId/cards', auth_1.requireAuth, (0, express_validator_1.query)('page').optional().isInt({ min: 1 }), (0, express_validator_1.query)('limit').optional().isInt({ min: 1, max: 100 }), async (req, res) => {
    const result = await (0, cardService_1.listCardsByAccount)(req.params.accountId, {
        page: parseInt(req.query.page) || 1,
        limit: parseInt(req.query.limit) || 10,
    });
    res.json(result);
});
// CT00 - Transaction List for an account (replaces COTRN00C)
router.get('/:accountId/transactions', auth_1.requireAuth, (0, express_validator_1.query)('typeCode').optional().isString().isLength({ min: 2, max: 2 }), (0, express_validator_1.query)('from').optional().isISO8601(), (0, express_validator_1.query)('to').optional().isISO8601(), (0, express_validator_1.query)('page').optional().isInt({ min: 1 }), (0, express_validator_1.query)('limit').optional().isInt({ min: 1, max: 200 }), async (req, res) => {
    const errors = (0, express_validator_1.validationResult)(req);
    if (!errors.isEmpty()) {
        return res.status(400).json({ errors: errors.array() });
    }
    const result = await (0, transactionService_1.listTransactions)(req.params.accountId, {
        page: parseInt(req.query.page) || 1,
        limit: parseInt(req.query.limit) || 20,
        typeCode: req.query.typeCode,
        from: req.query.from ? new Date(req.query.from) : undefined,
        to: req.query.to ? new Date(req.query.to) : undefined,
    });
    res.json(result);
});
exports.default = router;
//# sourceMappingURL=accounts.js.map