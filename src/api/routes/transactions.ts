import { Router } from 'express';
import { body, validationResult } from 'express-validator';
import { requireAuth, auditLog } from '../middleware/auth';
import { writeLimiter } from '../middleware/rateLimit';
import { getTransaction, postTransaction } from '../../services/transactionService';
import pool from '../../db/pool';

const router = Router();

/**
 * @swagger
 * /api/transactions/{transactionId}:
 *   get:
 *     summary: Get transaction by ID (replaces COTRN01C / CT01)
 *     tags: [Transactions]
 *     parameters:
 *       - in: path
 *         name: transactionId
 *         required: true
 *         schema: { type: string }
 *     responses:
 *       200:
 *         description: Transaction detail
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Transaction'
 *       401:
 *         $ref: '#/components/responses/Unauthorized'
 *       404:
 *         $ref: '#/components/responses/NotFound'
 * /api/transactions:
 *   post:
 *     summary: Post a new transaction (replaces COTRN02C / CT02; typeCode=02 replaces COBIL00C)
 *     tags: [Transactions]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [cardNumHash, typeCode, categoryCode, amount]
 *             properties:
 *               cardNumHash:   { type: string, minLength: 64, maxLength: 64 }
 *               typeCode:      { type: string, minLength: 2, maxLength: 2 }
 *               categoryCode:  { type: integer }
 *               amount:        { type: string, example: '125.50' }
 *               merchantName:  { type: string }
 *               merchantCity:  { type: string }
 *               merchantState: { type: string }
 *               description:   { type: string }
 *     responses:
 *       201:
 *         description: Transaction created
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Transaction'
 *       401:
 *         $ref: '#/components/responses/Unauthorized'
 *       404:
 *         description: Card or account not found
 *       422:
 *         description: Credit limit exceeded
 */
// CT01 - Transaction View (replaces COTRN01C)
router.get('/:transactionId', requireAuth, async (req, res) => {
  const txn = await getTransaction(req.params.transactionId);
  if (!txn) {
    return res.status(404).json({ error: 'TRANSACTION_NOT_FOUND' });
  }
  await auditLog(pool, req, 'VIEW_TRANSACTION', 'transaction', req.params.transactionId);
  res.json(txn);
});

// CT02 - Transaction Add (replaces COTRN02C)
// CB00 - Bill Payment (replaces COBIL00C) when typeCode='02'
router.post('/',
  requireAuth, writeLimiter,
  body('cardNumHash').isString().isLength({ min: 64, max: 64 }),
  body('typeCode').isString().isLength({ min: 2, max: 2 }),
  body('categoryCode').isInt({ min: 1 }),
  body('amount').isDecimal({ decimal_digits: '0,2' }),
  body('merchantName').optional().isString().trim().isLength({ max: 50 }),
  body('merchantCity').optional().isString().trim().isLength({ max: 50 }),
  body('merchantZip').optional().isString().trim().isLength({ max: 10 }),
  body('description').optional().isString().trim().isLength({ max: 100 }),
  body('source').optional().isString().trim().isLength({ max: 10 }),
  async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    try {
      const txn = await postTransaction(req.body);
      await auditLog(pool, req, 'POST_TRANSACTION', 'transaction', txn.transactionId, {
        amount: req.body.amount,
        typeCode: req.body.typeCode,
      });
      res.status(201).json(txn);
    } catch (err: any) {
      if (err.message === 'CARD_NOT_FOUND') {
        return res.status(404).json({ error: 'CARD_NOT_FOUND' });
      }
      if (err.message === 'CREDIT_LIMIT_EXCEEDED') {
        return res.status(422).json({ error: 'CREDIT_LIMIT_EXCEEDED' });
      }
      if (err.message === 'ACCOUNT_NOT_FOUND') {
        return res.status(404).json({ error: 'ACCOUNT_NOT_FOUND' });
      }
      res.status(500).json({ error: 'INTERNAL_ERROR' });
    }
  }
);

// Transaction types reference data
router.get('/types/list', requireAuth, async (_req, res) => {
  const result = await pool.query(
    'SELECT * FROM transaction_types ORDER BY type_code'
  );
  res.json(result.rows);
});

// Transaction categories reference data
router.get('/categories/list', requireAuth, async (req, res) => {
  const params: any[] = [];
  const where = req.query.typeCode
    ? `WHERE type_code = $${params.push(req.query.typeCode)}`
    : '';
  const result = await pool.query(
    `SELECT * FROM transaction_categories ${where} ORDER BY type_code, category_code`,
    params
  );
  res.json(result.rows);
});

export default router;
