"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const express_validator_1 = require("express-validator");
const auth_1 = require("../middleware/auth");
const cardService_1 = require("../../services/cardService");
const pool_1 = __importDefault(require("../../db/pool"));
const router = (0, express_1.Router)();
// CCDL - Credit Card View (replaces COCRDSLC)
router.get('/:cardNumHash', auth_1.requireAuth, async (req, res) => {
    const card = await (0, cardService_1.getCardByHash)(req.params.cardNumHash);
    if (!card) {
        return res.status(404).json({ error: 'CARD_NOT_FOUND' });
    }
    await (0, auth_1.auditLog)(pool_1.default, req, 'VIEW_CARD', 'card', req.params.cardNumHash);
    res.json(card);
});
// CCUP - Credit Card Update (replaces COCRDUPC) - admin only
router.put('/:cardNumHash', auth_1.requireAuth, auth_1.requireAdmin, (0, express_validator_1.body)('activeStatus').optional().isIn(['A', 'I']), (0, express_validator_1.body)('embossedName').optional().isString().trim().isLength({ max: 50 }), (0, express_validator_1.body)('expiryDate').optional().isISO8601(), async (req, res) => {
    const errors = (0, express_validator_1.validationResult)(req);
    if (!errors.isEmpty()) {
        return res.status(400).json({ errors: errors.array() });
    }
    try {
        const updated = await (0, cardService_1.updateCard)(req.params.cardNumHash, {
            activeStatus: req.body.activeStatus,
            embossedName: req.body.embossedName,
            expiryDate: req.body.expiryDate ? new Date(req.body.expiryDate) : undefined,
        });
        if (!updated) {
            return res.status(404).json({ error: 'CARD_NOT_FOUND' });
        }
        await (0, auth_1.auditLog)(pool_1.default, req, 'UPDATE_CARD', 'card', req.params.cardNumHash, {
            activeStatus: req.body.activeStatus,
        });
        res.json(updated);
    }
    catch (err) {
        res.status(500).json({ error: 'INTERNAL_ERROR' });
    }
});
exports.default = router;
//# sourceMappingURL=cards.js.map