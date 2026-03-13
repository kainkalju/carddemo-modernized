"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const express_validator_1 = require("express-validator");
const auth_1 = require("../middleware/auth");
const transactionTypeService_1 = require("../../services/transactionTypeService");
// ============================================================
// Transaction Type Routes (admin only)
// Replaces CTLI (COTRTLIC) + CTTU (COTRTUPC) CICS transactions
// Admin Menu options 5 and 6
// ============================================================
const router = (0, express_1.Router)();
/**
 * @swagger
 * /api/transaction-types:
 *   get:
 *     summary: List all transaction types (replaces CTLI/COTRTLIC browse)
 *     tags: [Transaction Types]
 *     responses:
 *       200:
 *         description: Array of transaction types
 *   post:
 *     summary: Create a transaction type (replaces CTTU/COTRTUPC add)
 *     tags: [Transaction Types]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [typeCode, description]
 *             properties:
 *               typeCode:    { type: string, maxLength: 2 }
 *               description: { type: string, maxLength: 50 }
 *     responses:
 *       201:
 *         description: Created transaction type
 *       400:
 *         $ref: '#/components/responses/BadRequest'
 *       403:
 *         $ref: '#/components/responses/Forbidden'
 * /api/transaction-types/{typeCode}:
 *   put:
 *     summary: Update description (replaces CTTU edit)
 *     tags: [Transaction Types]
 *     parameters:
 *       - in: path
 *         name: typeCode
 *         required: true
 *         schema: { type: string }
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [description]
 *             properties:
 *               description: { type: string, maxLength: 50 }
 *     responses:
 *       200:
 *         description: Updated type
 *       404:
 *         $ref: '#/components/responses/NotFound'
 *   delete:
 *     summary: Delete a transaction type with referential check (replaces CTLI delete)
 *     tags: [Transaction Types]
 *     parameters:
 *       - in: path
 *         name: typeCode
 *         required: true
 *         schema: { type: string }
 *     responses:
 *       204:
 *         description: Deleted
 *       409:
 *         description: Referenced by transactions or categories
 * /api/transaction-types/{typeCode}/categories:
 *   get:
 *     summary: List categories for a transaction type
 *     tags: [Transaction Types]
 *     parameters:
 *       - in: path
 *         name: typeCode
 *         required: true
 *         schema: { type: string }
 *     responses:
 *       200:
 *         description: Array of categories
 */
// GET /api/transaction-types — CTLI browse (all users can read)
router.get('/', auth_1.requireAuth, async (_req, res) => {
    const types = await (0, transactionTypeService_1.listTransactionTypes)();
    res.json(types);
});
// GET /api/transaction-types/:typeCode/categories
router.get('/:typeCode/categories', auth_1.requireAuth, async (req, res) => {
    const cats = await (0, transactionTypeService_1.listTransactionCategories)(req.params.typeCode);
    res.json(cats);
});
// POST /api/transaction-types — CTTU create (admin only)
router.post('/', auth_1.requireAuth, auth_1.requireAdmin, (0, express_validator_1.body)('typeCode').isString().trim().isLength({ min: 1, max: 2 }), (0, express_validator_1.body)('description').isString().trim().notEmpty().isLength({ max: 50 }), async (req, res) => {
    const errors = (0, express_validator_1.validationResult)(req);
    if (!errors.isEmpty()) {
        return res.status(400).json({ errors: errors.array() });
    }
    try {
        const type = await (0, transactionTypeService_1.createTransactionType)(req.body.typeCode, req.body.description);
        res.status(201).json(type);
    }
    catch (err) {
        if (err.code === '23505') {
            return res.status(409).json({ error: 'TYPE_CODE_EXISTS' });
        }
        res.status(500).json({ error: 'INTERNAL_ERROR' });
    }
});
// PUT /api/transaction-types/:typeCode — CTTU edit (admin only)
router.put('/:typeCode', auth_1.requireAuth, auth_1.requireAdmin, (0, express_validator_1.body)('description').isString().trim().notEmpty().isLength({ max: 50 }), async (req, res) => {
    const errors = (0, express_validator_1.validationResult)(req);
    if (!errors.isEmpty()) {
        return res.status(400).json({ errors: errors.array() });
    }
    const updated = await (0, transactionTypeService_1.updateTransactionType)(req.params.typeCode, req.body.description);
    if (!updated) {
        return res.status(404).json({ error: 'TYPE_NOT_FOUND' });
    }
    res.json(updated);
});
// DELETE /api/transaction-types/:typeCode — CTLI delete (admin only)
router.delete('/:typeCode', auth_1.requireAuth, auth_1.requireAdmin, async (req, res) => {
    const result = await (0, transactionTypeService_1.deleteTransactionType)(req.params.typeCode);
    if (!result.deleted) {
        return res.status(409).json({ error: result.reason });
    }
    res.status(204).send();
});
exports.default = router;
//# sourceMappingURL=transactionTypes.js.map