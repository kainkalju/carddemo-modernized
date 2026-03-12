"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const express_validator_1 = require("express-validator");
const auth_1 = require("../middleware/auth");
const authService_1 = require("../../services/authService");
const pool_1 = __importDefault(require("../../db/pool"));
const router = (0, express_1.Router)();
function rowToUser(row) {
    return {
        id: Number(row.id),
        userId: row.user_id,
        firstName: row.first_name,
        lastName: row.last_name,
        userType: row.user_type,
        createdAt: row.created_at,
    };
}
// CU00 - List Users (Admin only - replaces COUSR00C)
router.get('/', auth_1.requireAuth, auth_1.requireAdmin, async (req, res) => {
    const page = parseInt(req.query.page) || 1;
    const limit = Math.min(parseInt(req.query.limit) || 10, 100);
    const offset = (page - 1) * limit;
    const [dataRes, countRes] = await Promise.all([
        pool_1.default.query(`SELECT id, user_id, first_name, last_name, user_type, created_at
       FROM users ORDER BY user_id LIMIT $1 OFFSET $2`, [limit, offset]),
        pool_1.default.query('SELECT COUNT(*) FROM users'),
    ]);
    const total = parseInt(countRes.rows[0].count);
    res.json({
        data: dataRes.rows.map(rowToUser),
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
    });
});
// CU01 - Add User (Admin only - replaces COUSR01C)
router.post('/', auth_1.requireAuth, auth_1.requireAdmin, (0, express_validator_1.body)('userId').isString().trim().isLength({ min: 1, max: 8 }), (0, express_validator_1.body)('firstName').isString().trim().notEmpty(), (0, express_validator_1.body)('lastName').isString().trim().notEmpty(), (0, express_validator_1.body)('password').isString().isLength({ min: 8 }), (0, express_validator_1.body)('userType').isIn(['A', 'U']), async (req, res) => {
    const errors = (0, express_validator_1.validationResult)(req);
    if (!errors.isEmpty()) {
        return res.status(400).json({ errors: errors.array() });
    }
    try {
        const { userId, firstName, lastName, password, userType } = req.body;
        await (0, authService_1.createUser)(userId, firstName, lastName, password, userType);
        res.status(201).json({ message: 'User created', userId });
    }
    catch (err) {
        if (err.code === '23505') {
            return res.status(409).json({ error: 'USER_ALREADY_EXISTS' });
        }
        res.status(500).json({ error: 'INTERNAL_ERROR' });
    }
});
// CU02 - Update User (Admin only - replaces COUSR02C)
router.put('/:userId', auth_1.requireAuth, auth_1.requireAdmin, (0, express_validator_1.body)('firstName').optional().isString().trim(), (0, express_validator_1.body)('lastName').optional().isString().trim(), (0, express_validator_1.body)('userType').optional().isIn(['A', 'U']), async (req, res) => {
    const errors = (0, express_validator_1.validationResult)(req);
    if (!errors.isEmpty()) {
        return res.status(400).json({ errors: errors.array() });
    }
    const { userId } = req.params;
    const fields = [];
    const params = [];
    if (req.body.firstName)
        fields.push(`first_name = $${params.push(req.body.firstName)}`);
    if (req.body.lastName)
        fields.push(`last_name = $${params.push(req.body.lastName)}`);
    if (req.body.userType)
        fields.push(`user_type = $${params.push(req.body.userType)}`);
    if (fields.length === 0) {
        return res.status(400).json({ error: 'NO_FIELDS_TO_UPDATE' });
    }
    fields.push('updated_at = NOW()');
    params.push(userId);
    const result = await pool_1.default.query(`UPDATE users SET ${fields.join(', ')} WHERE user_id = $${params.length}
       RETURNING id, user_id, first_name, last_name, user_type`, params);
    if (result.rows.length === 0) {
        return res.status(404).json({ error: 'USER_NOT_FOUND' });
    }
    res.json(rowToUser(result.rows[0]));
});
// CU03 - Delete User (Admin only - replaces COUSR03C)
router.delete('/:userId', auth_1.requireAuth, auth_1.requireAdmin, async (req, res) => {
    const result = await pool_1.default.query('DELETE FROM users WHERE user_id = $1 RETURNING user_id', [req.params.userId]);
    if (result.rows.length === 0) {
        return res.status(404).json({ error: 'USER_NOT_FOUND' });
    }
    res.json({ message: 'User deleted', userId: result.rows[0].user_id });
});
exports.default = router;
//# sourceMappingURL=users.js.map