"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const express_validator_1 = require("express-validator");
const auth_1 = require("../middleware/auth");
const customerService_1 = require("../../services/customerService");
// ============================================================
// Customer Routes (replaces customer section of COACTVWC/COACTUPC)
// CVCUS01Y → customers table
//
// GET  /api/customers/:customerId            — replaces CAVW customer section
// GET  /api/customers/by-account/:accountId  — join via card_xref
// PUT  /api/customers/:customerId            — replaces CAUP customer fields
// ============================================================
const router = (0, express_1.Router)();
/**
 * @swagger
 * /api/customers/by-account/{accountId}:
 *   get:
 *     summary: Get customer linked to an account via card_xref (replaces COACTVWC customer join)
 *     tags: [Customers]
 *     parameters:
 *       - in: path
 *         name: accountId
 *         required: true
 *         schema: { type: string }
 *     responses:
 *       200:
 *         description: Customer record
 *       404:
 *         $ref: '#/components/responses/NotFound'
 * /api/customers/{customerId}:
 *   get:
 *     summary: Get customer by customer ID
 *     tags: [Customers]
 *     parameters:
 *       - in: path
 *         name: customerId
 *         required: true
 *         schema: { type: string }
 *     responses:
 *       200:
 *         description: Customer record
 *       404:
 *         $ref: '#/components/responses/NotFound'
 *   put:
 *     summary: Update customer contact and address fields (admin only)
 *     tags: [Customers]
 *     parameters:
 *       - in: path
 *         name: customerId
 *         required: true
 *         schema: { type: string }
 *     requestBody:
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               firstName:       { type: string }
 *               middleName:      { type: string }
 *               lastName:        { type: string }
 *               addrLine1:       { type: string }
 *               addrLine2:       { type: string }
 *               addrLine3:       { type: string }
 *               addrStateCode:   { type: string }
 *               addrCountryCode: { type: string }
 *               addrZip:         { type: string }
 *               phoneNum1:       { type: string }
 *               phoneNum2:       { type: string }
 *               ficoCreditScore: { type: integer }
 *     responses:
 *       200:
 *         description: Updated customer
 *       403:
 *         $ref: '#/components/responses/Forbidden'
 *       404:
 *         $ref: '#/components/responses/NotFound'
 */
// GET /api/customers/by-account/:accountId — via card_xref join
// Must be defined before /:customerId to avoid routing collision
router.get('/by-account/:accountId', auth_1.requireAuth, async (req, res) => {
    const customer = await (0, customerService_1.getCustomerByAccountId)(req.params.accountId);
    if (!customer) {
        return res.status(404).json({ error: 'CUSTOMER_NOT_FOUND' });
    }
    res.json(customer);
});
// GET /api/customers/:customerId
router.get('/:customerId', auth_1.requireAuth, async (req, res) => {
    const customer = await (0, customerService_1.getCustomer)(req.params.customerId);
    if (!customer) {
        return res.status(404).json({ error: 'CUSTOMER_NOT_FOUND' });
    }
    res.json(customer);
});
// PUT /api/customers/:customerId — admin only
router.put('/:customerId', auth_1.requireAuth, auth_1.requireAdmin, (0, express_validator_1.body)('firstName').optional().isString().trim().notEmpty(), (0, express_validator_1.body)('middleName').optional().isString().trim(), (0, express_validator_1.body)('lastName').optional().isString().trim().notEmpty(), (0, express_validator_1.body)('addrLine1').optional().isString().trim(), (0, express_validator_1.body)('addrLine2').optional().isString().trim(), (0, express_validator_1.body)('addrLine3').optional().isString().trim(), (0, express_validator_1.body)('addrStateCode').optional().isString().trim().isLength({ max: 2 }), (0, express_validator_1.body)('addrCountryCode').optional().isString().trim().isLength({ max: 3 }), (0, express_validator_1.body)('addrZip').optional().isString().trim().isLength({ max: 10 }), (0, express_validator_1.body)('phoneNum1').optional().isString().trim().isLength({ max: 15 }), (0, express_validator_1.body)('phoneNum2').optional().isString().trim().isLength({ max: 15 }), (0, express_validator_1.body)('eftAccountId').optional().isString().trim().isLength({ max: 10 }), (0, express_validator_1.body)('ficoCreditScore').optional().isInt({ min: 300, max: 850 }), async (req, res) => {
    const errors = (0, express_validator_1.validationResult)(req);
    if (!errors.isEmpty()) {
        return res.status(400).json({ errors: errors.array() });
    }
    try {
        const updated = await (0, customerService_1.updateCustomer)(req.params.customerId, req.body);
        if (!updated) {
            return res.status(404).json({ error: 'CUSTOMER_NOT_FOUND' });
        }
        res.json(updated);
    }
    catch (err) {
        res.status(500).json({ error: 'INTERNAL_ERROR' });
    }
});
exports.default = router;
//# sourceMappingURL=customers.js.map