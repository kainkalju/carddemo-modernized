import { Router } from 'express';
import { body, validationResult } from 'express-validator';
import { requireAuth, requireAdmin } from '../middleware/auth';
import { createUser } from '../../services/authService';
import pool from '../../db/pool';

const router = Router();

function rowToUser(row: Record<string, any>) {
  return {
    id:        Number(row.id),
    userId:    row.user_id,
    firstName: row.first_name,
    lastName:  row.last_name,
    userType:  row.user_type,
    createdAt: row.created_at,
  };
}

// CU00 - List Users (Admin only - replaces COUSR00C)
router.get('/', requireAuth, requireAdmin, async (req, res) => {
  const page  = parseInt(req.query.page as string) || 1;
  const limit = Math.min(parseInt(req.query.limit as string) || 10, 100);
  const offset = (page - 1) * limit;

  const [dataRes, countRes] = await Promise.all([
    pool.query(
      `SELECT id, user_id, first_name, last_name, user_type, created_at
       FROM users ORDER BY user_id LIMIT $1 OFFSET $2`,
      [limit, offset]
    ),
    pool.query('SELECT COUNT(*) FROM users'),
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
router.post('/',
  requireAuth,
  requireAdmin,
  body('userId').isString().trim().isLength({ min: 1, max: 8 }),
  body('firstName').isString().trim().notEmpty(),
  body('lastName').isString().trim().notEmpty(),
  body('password').isString().isLength({ min: 8 }),
  body('userType').isIn(['A', 'U']),
  async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    try {
      const { userId, firstName, lastName, password, userType } = req.body;
      await createUser(userId, firstName, lastName, password, userType);
      res.status(201).json({ message: 'User created', userId });
    } catch (err: any) {
      if (err.code === '23505') {
        return res.status(409).json({ error: 'USER_ALREADY_EXISTS' });
      }
      res.status(500).json({ error: 'INTERNAL_ERROR' });
    }
  }
);

// CU02 - Update User (Admin only - replaces COUSR02C)
router.put('/:userId',
  requireAuth,
  requireAdmin,
  body('firstName').optional().isString().trim(),
  body('lastName').optional().isString().trim(),
  body('userType').optional().isIn(['A', 'U']),
  async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const { userId } = req.params;
    const fields: string[] = [];
    const params: any[] = [];

    if (req.body.firstName) fields.push(`first_name = $${params.push(req.body.firstName)}`);
    if (req.body.lastName)  fields.push(`last_name = $${params.push(req.body.lastName)}`);
    if (req.body.userType)  fields.push(`user_type = $${params.push(req.body.userType)}`);

    if (fields.length === 0) {
      return res.status(400).json({ error: 'NO_FIELDS_TO_UPDATE' });
    }
    fields.push('updated_at = NOW()');
    params.push(userId);

    const result = await pool.query(
      `UPDATE users SET ${fields.join(', ')} WHERE user_id = $${params.length}
       RETURNING id, user_id, first_name, last_name, user_type`,
      params
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'USER_NOT_FOUND' });
    }
    res.json(rowToUser(result.rows[0]));
  }
);

// CU03 - Delete User (Admin only - replaces COUSR03C)
router.delete('/:userId', requireAuth, requireAdmin, async (req, res) => {
  const result = await pool.query(
    'DELETE FROM users WHERE user_id = $1 RETURNING user_id',
    [req.params.userId]
  );
  if (result.rows.length === 0) {
    return res.status(404).json({ error: 'USER_NOT_FOUND' });
  }
  res.json({ message: 'User deleted', userId: result.rows[0].user_id });
});

export default router;
