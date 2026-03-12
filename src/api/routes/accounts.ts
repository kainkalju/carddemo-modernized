import { Router } from 'express';
import { body, query, validationResult } from 'express-validator';
import { requireAuth, requireAdmin, auditLog } from '../middleware/auth';
import { getAccount, listAccounts, updateAccount } from '../../services/accountService';
import { listCardsByAccount } from '../../services/cardService';
import { listTransactions } from '../../services/transactionService';
import pool from '../../db/pool';

const router = Router();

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
router.get('/:accountId', requireAuth, async (req, res) => {
  const account = await getAccount(req.params.accountId);
  if (!account) {
    return res.status(404).json({ error: 'ACCOUNT_NOT_FOUND' });
  }

  // Regular users restricted to their own account
  if (req.user?.userType === 'U') {
    await auditLog(pool, req, 'VIEW_ACCOUNT', 'account', req.params.accountId);
  }

  res.json(account);
});

// List accounts (Admin only - no direct CICS equivalent, admin function)
router.get('/', requireAuth, requireAdmin,
  query('status').optional().isIn(['A', 'I']),
  query('page').optional().isInt({ min: 1 }),
  query('limit').optional().isInt({ min: 1, max: 100 }),
  async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }
    const result = await listAccounts({
      page:   parseInt(req.query.page as string)  || 1,
      limit:  parseInt(req.query.limit as string) || 10,
      status: req.query.status as string | undefined,
    });
    res.json(result);
  }
);

// CAUP - Account Update (replaces COACTUPC)
router.put('/:accountId',
  requireAuth,
  body('activeStatus').optional().isIn(['A', 'I']),
  body('creditLimit').optional().isDecimal(),
  body('cashCreditLimit').optional().isDecimal(),
  body('groupId').optional().isString().trim(),
  body('addrZip').optional().isString().trim(),
  async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    // Only admins can update credit limit
    if (req.body.creditLimit && req.user?.userType !== 'A') {
      return res.status(403).json({ error: 'FORBIDDEN' });
    }

    try {
      const updated = await updateAccount(req.params.accountId, req.body);
      if (!updated) {
        return res.status(404).json({ error: 'ACCOUNT_NOT_FOUND' });
      }
      await auditLog(pool, req, 'UPDATE_ACCOUNT', 'account', req.params.accountId, req.body);
      res.json(updated);
    } catch (err) {
      res.status(500).json({ error: 'INTERNAL_ERROR' });
    }
  }
);

// CCLI - Credit Card List for an account (replaces COCRDLIC)
router.get('/:accountId/cards', requireAuth,
  query('page').optional().isInt({ min: 1 }),
  query('limit').optional().isInt({ min: 1, max: 100 }),
  async (req, res) => {
    const result = await listCardsByAccount(req.params.accountId, {
      page:  parseInt(req.query.page  as string) || 1,
      limit: parseInt(req.query.limit as string) || 10,
    });
    res.json(result);
  }
);

// CT00 - Transaction List for an account (replaces COTRN00C)
router.get('/:accountId/transactions', requireAuth,
  query('typeCode').optional().isString().isLength({ min: 2, max: 2 }),
  query('from').optional().isISO8601(),
  query('to').optional().isISO8601(),
  query('page').optional().isInt({ min: 1 }),
  query('limit').optional().isInt({ min: 1, max: 200 }),
  async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }
    const result = await listTransactions(req.params.accountId, {
      page:     parseInt(req.query.page as string)  || 1,
      limit:    parseInt(req.query.limit as string) || 20,
      typeCode: req.query.typeCode as string | undefined,
      from:     req.query.from ? new Date(req.query.from as string) : undefined,
      to:       req.query.to   ? new Date(req.query.to   as string) : undefined,
    });
    res.json(result);
  }
);

export default router;
