import pool from '../db/pool';

// ============================================================
// Transaction Type Service
// Replaces CTLI (COTRTLIC) + CTTU (COTRTUPC) CICS transactions
// Admin Menu options 5 (list/edit/delete) and 6 (add/edit)
// CVTRA03Y → transaction_types table
// CVTRA04Y → transaction_categories table
// ============================================================

export interface TransactionType {
  typeCode:    string;
  description: string;
}

export interface TransactionCategory {
  typeCode:     string;
  categoryCode: number;
  description:  string;
}

// CTLI browse — list all transaction types
export async function listTransactionTypes(): Promise<TransactionType[]> {
  const res = await pool.query(
    'SELECT type_code, description FROM transaction_types ORDER BY type_code',
  );
  return res.rows.map(r => ({ typeCode: r.type_code, description: r.description }));
}

// CTTU create
export async function createTransactionType(
  typeCode: string,
  description: string,
): Promise<TransactionType> {
  const res = await pool.query(
    `INSERT INTO transaction_types (type_code, description)
     VALUES ($1, $2) RETURNING *`,
    [typeCode.padEnd(2), description],
  );
  return { typeCode: res.rows[0].type_code, description: res.rows[0].description };
}

// CTTU edit / CTLI inline update
export async function updateTransactionType(
  typeCode: string,
  description: string,
): Promise<TransactionType | null> {
  const res = await pool.query(
    `UPDATE transaction_types SET description = $1
     WHERE type_code = $2 RETURNING *`,
    [description, typeCode],
  );
  if (!res.rows[0]) return null;
  return { typeCode: res.rows[0].type_code, description: res.rows[0].description };
}

// CTLI delete — refuse if transactions reference this type
export async function deleteTransactionType(typeCode: string): Promise<{ deleted: boolean; reason?: string }> {
  // Referential check against transactions and categories
  const txnRef = await pool.query(
    'SELECT 1 FROM transactions WHERE type_code = $1 LIMIT 1',
    [typeCode],
  );
  if (txnRef.rows.length > 0) {
    return { deleted: false, reason: 'TRANSACTIONS_EXIST' };
  }

  const catRef = await pool.query(
    'SELECT 1 FROM transaction_categories WHERE type_code = $1 LIMIT 1',
    [typeCode],
  );
  if (catRef.rows.length > 0) {
    return { deleted: false, reason: 'CATEGORIES_EXIST' };
  }

  const res = await pool.query(
    'DELETE FROM transaction_types WHERE type_code = $1',
    [typeCode],
  );
  return { deleted: (res.rowCount ?? 0) > 0 };
}

// List categories for a type (used by detail screen)
export async function listTransactionCategories(typeCode: string): Promise<TransactionCategory[]> {
  const res = await pool.query(
    `SELECT type_code, category_code, description
     FROM transaction_categories WHERE type_code = $1
     ORDER BY category_code`,
    [typeCode],
  );
  return res.rows.map(r => ({
    typeCode:     r.type_code,
    categoryCode: parseInt(r.category_code),
    description:  r.description,
  }));
}
