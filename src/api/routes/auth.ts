import { Router } from 'express';
import { body, validationResult } from 'express-validator';
import { login } from '../../services/authService';
import { requireAuth } from '../middleware/auth';

const router = Router();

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
router.post('/login',
  body('userId').isString().trim().notEmpty(),
  body('password').isString().notEmpty(),
  async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    try {
      const result = await login(req.body);
      res.json(result);
    } catch (err: any) {
      if (err.message === 'INVALID_CREDENTIALS') {
        return res.status(401).json({ error: 'INVALID_CREDENTIALS' });
      }
      res.status(500).json({ error: 'INTERNAL_ERROR' });
    }
  }
);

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
router.get('/me', requireAuth, (req, res) => {
  res.json(req.user);
});

export default router;
