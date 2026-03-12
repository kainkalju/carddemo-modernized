"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const express_validator_1 = require("express-validator");
const authService_1 = require("../../services/authService");
const auth_1 = require("../middleware/auth");
const router = (0, express_1.Router)();
/**
 * @swagger
 * /api/auth/login:
 *   post:
 *     summary: Authenticate user and obtain JWT (replaces COSGN00C / CC00)
 *     tags: [Auth]
 *     security: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/LoginRequest'
 *     responses:
 *       200:
 *         description: Successful login — returns JWT token and user info
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/LoginResponse'
 *       400:
 *         description: Missing or invalid fields
 *       401:
 *         description: Invalid credentials
 */
// CC00 - Signon Screen (replaces COSGN00C + VSAM USRSEC read)
router.post('/login', (0, express_validator_1.body)('userId').isString().trim().notEmpty(), (0, express_validator_1.body)('password').isString().notEmpty(), async (req, res) => {
    const errors = (0, express_validator_1.validationResult)(req);
    if (!errors.isEmpty()) {
        return res.status(400).json({ errors: errors.array() });
    }
    try {
        const result = await (0, authService_1.login)(req.body);
        res.json(result);
    }
    catch (err) {
        if (err.message === 'INVALID_CREDENTIALS') {
            return res.status(401).json({ error: 'INVALID_CREDENTIALS' });
        }
        res.status(500).json({ error: 'INTERNAL_ERROR' });
    }
});
/**
 * @swagger
 * /api/auth/me:
 *   get:
 *     summary: Return the current authenticated user's payload
 *     tags: [Auth]
 *     responses:
 *       200:
 *         description: JWT payload (userId, userType)
 *       401:
 *         $ref: '#/components/responses/Unauthorized'
 */
// Token validation endpoint
router.get('/me', auth_1.requireAuth, (req, res) => {
    res.json(req.user);
});
exports.default = router;
//# sourceMappingURL=auth.js.map