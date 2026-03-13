"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.listTransactionTypes = listTransactionTypes;
exports.createTransactionType = createTransactionType;
exports.updateTransactionType = updateTransactionType;
exports.deleteTransactionType = deleteTransactionType;
exports.listTransactionCategories = listTransactionCategories;
const pool_1 = __importDefault(require("../db/pool"));
// CTLI browse — list all transaction types
async function listTransactionTypes() {
    const res = await pool_1.default.query('SELECT type_code, description FROM transaction_types ORDER BY type_code');
    return res.rows.map(r => ({ typeCode: r.type_code, description: r.description }));
}
// CTTU create
async function createTransactionType(typeCode, description) {
    const res = await pool_1.default.query(`INSERT INTO transaction_types (type_code, description)
     VALUES ($1, $2) RETURNING *`, [typeCode.padEnd(2), description]);
    return { typeCode: res.rows[0].type_code, description: res.rows[0].description };
}
// CTTU edit / CTLI inline update
async function updateTransactionType(typeCode, description) {
    const res = await pool_1.default.query(`UPDATE transaction_types SET description = $1
     WHERE type_code = $2 RETURNING *`, [description, typeCode]);
    if (!res.rows[0])
        return null;
    return { typeCode: res.rows[0].type_code, description: res.rows[0].description };
}
// CTLI delete — refuse if transactions reference this type
async function deleteTransactionType(typeCode) {
    // Referential check against transactions and categories
    const txnRef = await pool_1.default.query('SELECT 1 FROM transactions WHERE type_code = $1 LIMIT 1', [typeCode]);
    if (txnRef.rows.length > 0) {
        return { deleted: false, reason: 'TRANSACTIONS_EXIST' };
    }
    const catRef = await pool_1.default.query('SELECT 1 FROM transaction_categories WHERE type_code = $1 LIMIT 1', [typeCode]);
    if (catRef.rows.length > 0) {
        return { deleted: false, reason: 'CATEGORIES_EXIST' };
    }
    const res = await pool_1.default.query('DELETE FROM transaction_types WHERE type_code = $1', [typeCode]);
    return { deleted: (res.rowCount ?? 0) > 0 };
}
// List categories for a type (used by detail screen)
async function listTransactionCategories(typeCode) {
    const res = await pool_1.default.query(`SELECT type_code, category_code, description
     FROM transaction_categories WHERE type_code = $1
     ORDER BY category_code`, [typeCode]);
    return res.rows.map(r => ({
        typeCode: r.type_code,
        categoryCode: parseInt(r.category_code),
        description: r.description,
    }));
}
//# sourceMappingURL=transactionTypeService.js.map