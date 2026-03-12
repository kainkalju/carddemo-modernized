import pool from '../db/pool';
import { Card, PaginatedResult, PaginationQuery } from '../types';
import { hashValue } from './authService';

function rowToCard(row: Record<string, any>): Card {
  return {
    id:            Number(row.id),
    cardNumLast4:  row.card_num_last4,
    cardNumHash:   row.card_num_hash,
    accountId:     String(row.account_id),
    embossedName:  row.embossed_name || undefined,
    expiryDate:    row.expiry_date ? new Date(row.expiry_date) : undefined,
    activeStatus:  row.active_status,
    createdAt:     new Date(row.created_at),
    updatedAt:     new Date(row.updated_at),
  };
}

// Replaces COCRDLIC (CICS CCLI - Credit Card List)
export async function listCardsByAccount(
  accountId: string,
  query: PaginationQuery
): Promise<PaginatedResult<Card>> {
  const limit  = Math.min(query.limit || 10, 100);
  const offset = ((query.page || 1) - 1) * limit;

  const [dataRes, countRes] = await Promise.all([
    pool.query(
      `SELECT * FROM cards WHERE account_id = $1 ORDER BY created_at DESC LIMIT $2 OFFSET $3`,
      [accountId, limit, offset]
    ),
    pool.query('SELECT COUNT(*) FROM cards WHERE account_id = $1', [accountId]),
  ]);

  const total = parseInt(countRes.rows[0].count);
  return {
    data:       dataRes.rows.map(rowToCard),
    total,
    page:       query.page || 1,
    limit,
    totalPages: Math.ceil(total / limit),
  };
}

// Replaces COCRDSLC (CICS CCDL - Credit Card View/Detail)
export async function getCardByHash(cardNumHash: string): Promise<Card | null> {
  const result = await pool.query(
    'SELECT * FROM cards WHERE card_num_hash = $1',
    [cardNumHash]
  );
  return result.rows[0] ? rowToCard(result.rows[0]) : null;
}

// Replaces COCRDUPC (CICS CCUP - Credit Card Update)
export async function updateCard(
  cardNumHash: string,
  updates: Partial<Pick<Card, 'activeStatus' | 'embossedName' | 'expiryDate'>>
): Promise<Card | null> {
  const fields: string[] = [];
  const params: any[]    = [];

  if (updates.activeStatus !== undefined) {
    fields.push(`active_status = $${params.push(updates.activeStatus)}`);
  }
  if (updates.embossedName !== undefined) {
    fields.push(`embossed_name = $${params.push(updates.embossedName)}`);
  }
  if (updates.expiryDate !== undefined) {
    fields.push(`expiry_date = $${params.push(updates.expiryDate)}`);
  }

  if (fields.length === 0) return getCardByHash(cardNumHash);

  fields.push(`updated_at = NOW()`);
  params.push(cardNumHash);

  const result = await pool.query(
    `UPDATE cards SET ${fields.join(', ')} WHERE card_num_hash = $${params.length} RETURNING *`,
    params
  );
  return result.rows[0] ? rowToCard(result.rows[0]) : null;
}

// Look up card → account mapping (replaces VSAM XREF-FILE random read)
export async function resolveCardAccount(cardNumHash: string): Promise<string | null> {
  const result = await pool.query(
    'SELECT account_id FROM card_xref WHERE card_num_hash = $1',
    [cardNumHash]
  );
  return result.rows[0]?.account_id?.toString() ?? null;
}
