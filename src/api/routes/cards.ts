import { Router } from 'express';
import { body, validationResult } from 'express-validator';
import { requireAuth, requireAdmin, auditLog } from '../middleware/auth';
import { getCardByHash, updateCard } from '../../services/cardService';
import pool from '../../db/pool';

const router = Router();

// CCDL - Credit Card View (replaces COCRDSLC)
router.get('/:cardNumHash', requireAuth, async (req, res) => {
  const card = await getCardByHash(req.params.cardNumHash);
  if (!card) {
    return res.status(404).json({ error: 'CARD_NOT_FOUND' });
  }
  await auditLog(pool, req, 'VIEW_CARD', 'card', req.params.cardNumHash);
  res.json(card);
});

// CCUP - Credit Card Update (replaces COCRDUPC) - admin only
router.put('/:cardNumHash',
  requireAuth, requireAdmin,
  body('activeStatus').optional().isIn(['A', 'I']),
  body('embossedName').optional().isString().trim().isLength({ max: 50 }),
  body('expiryDate').optional().isISO8601(),
  async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    try {
      const updated = await updateCard(req.params.cardNumHash, {
        activeStatus: req.body.activeStatus,
        embossedName: req.body.embossedName,
        expiryDate:   req.body.expiryDate ? new Date(req.body.expiryDate) : undefined,
      });

      if (!updated) {
        return res.status(404).json({ error: 'CARD_NOT_FOUND' });
      }

      await auditLog(pool, req, 'UPDATE_CARD', 'card', req.params.cardNumHash, {
        activeStatus: req.body.activeStatus,
      });

      res.json(updated);
    } catch (err) {
      res.status(500).json({ error: 'INTERNAL_ERROR' });
    }
  }
);

export default router;
