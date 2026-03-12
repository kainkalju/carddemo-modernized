"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.getAccount = getAccount;
exports.listAccounts = listAccounts;
exports.updateAccount = updateAccount;
exports.applyTransactionToAccount = applyTransactionToAccount;
const decimal_js_1 = require("decimal.js");
const pool_1 = __importDefault(require("../db/pool"));
function rowToAccount(row) {
    return {
        id: Number(row.id),
        accountId: String(row.account_id),
        activeStatus: row.active_status,
        currentBalance: new decimal_js_1.Decimal(row.current_balance),
        creditLimit: new decimal_js_1.Decimal(row.credit_limit),
        cashCreditLimit: new decimal_js_1.Decimal(row.cash_credit_limit),
        openDate: row.open_date ? new Date(row.open_date) : undefined,
        expiryDate: row.expiry_date ? new Date(row.expiry_date) : undefined,
        reissueDate: row.reissue_date ? new Date(row.reissue_date) : undefined,
        currCycleCredit: new decimal_js_1.Decimal(row.curr_cycle_credit),
        currCycleDebit: new decimal_js_1.Decimal(row.curr_cycle_debit),
        addrZip: row.addr_zip || undefined,
        groupId: row.group_id || undefined,
        createdAt: new Date(row.created_at),
        updatedAt: new Date(row.updated_at),
    };
}
// Replaces COACTVWC (CICS CAVW - Account View)
async function getAccount(accountId) {
    const result = await pool_1.default.query('SELECT * FROM accounts WHERE account_id = $1', [accountId]);
    return result.rows[0] ? rowToAccount(result.rows[0]) : null;
}
// Replaces COACTVWC list view with pagination (replaces VSAM browse)
async function listAccounts(query) {
    const limit = Math.min(query.limit || 10, 100);
    const offset = ((query.page || 1) - 1) * limit;
    const conditions = [];
    const params = [];
    if (query.status) {
        conditions.push(`active_status = $${params.push(query.status)}`);
    }
    const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
    const [dataRes, countRes] = await Promise.all([
        pool_1.default.query(`SELECT * FROM accounts ${where} ORDER BY account_id LIMIT $${params.push(limit)} OFFSET $${params.push(offset)}`, params),
        pool_1.default.query(`SELECT COUNT(*) FROM accounts ${where}`, params.slice(0, -2)),
    ]);
    const total = parseInt(countRes.rows[0].count);
    return {
        data: dataRes.rows.map(rowToAccount),
        total,
        page: query.page || 1,
        limit,
        totalPages: Math.ceil(total / limit),
    };
}
// Replaces COACTUPC (CICS CAUP - Account Update)
async function updateAccount(accountId, updates) {
    const fields = [];
    const params = [];
    if (updates.activeStatus !== undefined) {
        fields.push(`active_status = $${params.push(updates.activeStatus)}`);
    }
    if (updates.creditLimit !== undefined) {
        fields.push(`credit_limit = $${params.push(updates.creditLimit.toString())}`);
    }
    if (updates.cashCreditLimit !== undefined) {
        fields.push(`cash_credit_limit = $${params.push(updates.cashCreditLimit.toString())}`);
    }
    if (updates.groupId !== undefined) {
        fields.push(`group_id = $${params.push(updates.groupId)}`);
    }
    if (updates.addrZip !== undefined) {
        fields.push(`addr_zip = $${params.push(updates.addrZip)}`);
    }
    if (fields.length === 0)
        return getAccount(accountId);
    fields.push(`updated_at = NOW()`);
    params.push(accountId);
    const result = await pool_1.default.query(`UPDATE accounts SET ${fields.join(', ')} WHERE account_id = $${params.length} RETURNING *`, params);
    return result.rows[0] ? rowToAccount(result.rows[0]) : null;
}
// Used by batch transaction posting (CBTRN02C replacement)
async function applyTransactionToAccount(client, accountId, amount, typeCode) {
    // '02' = Payment (credit to account), everything else is debit
    const isCredit = typeCode === '02' || typeCode === '03' || typeCode === '05';
    const result = await client.query(`UPDATE accounts
     SET
       current_balance   = current_balance + $1,
       curr_cycle_debit  = curr_cycle_debit  + $2,
       curr_cycle_credit = curr_cycle_credit + $3,
       updated_at        = NOW()
     WHERE account_id = $4
     RETURNING *`, [
        isCredit ? amount.toString() : amount.negated().toString(),
        isCredit ? '0' : amount.toString(),
        isCredit ? amount.toString() : '0',
        accountId,
    ]);
    if (result.rows.length === 0) {
        throw new Error(`ACCOUNT_NOT_FOUND:${accountId}`);
    }
    return rowToAccount(result.rows[0]);
}
//# sourceMappingURL=accountService.js.map