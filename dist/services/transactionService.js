"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.listTransactions = listTransactions;
exports.getTransaction = getTransaction;
exports.postTransaction = postTransaction;
const decimal_js_1 = require("decimal.js");
const uuid_1 = require("uuid");
const pool_1 = __importStar(require("../db/pool"));
const accountService_1 = require("./accountService");
function rowToTransaction(row) {
    return {
        id: Number(row.id),
        transactionId: row.transaction_id,
        typeCode: row.type_code,
        categoryCode: parseInt(row.category_code),
        source: row.source || undefined,
        description: row.description || undefined,
        amount: new decimal_js_1.Decimal(row.amount),
        merchantId: row.merchant_id ? parseInt(row.merchant_id) : undefined,
        merchantName: row.merchant_name || undefined,
        merchantCity: row.merchant_city || undefined,
        merchantZip: row.merchant_zip || undefined,
        cardNumHash: row.card_num_hash,
        accountId: String(row.account_id),
        origTs: new Date(row.orig_ts),
        procTs: row.proc_ts ? new Date(row.proc_ts) : undefined,
        status: row.status,
        rejectReason: row.reject_reason || undefined,
        createdAt: new Date(row.created_at),
    };
}
// Replaces COTRN00C (CICS CT00 - Transaction List) with pagination
async function listTransactions(accountId, query) {
    const limit = Math.min(query.limit || 20, 200);
    const offset = ((query.page || 1) - 1) * limit;
    const conditions = ['account_id = $1'];
    const params = [accountId];
    if (query.typeCode) {
        conditions.push(`type_code = $${params.push(query.typeCode)}`);
    }
    if (query.from) {
        conditions.push(`orig_ts >= $${params.push(query.from)}`);
    }
    if (query.to) {
        conditions.push(`orig_ts <= $${params.push(query.to)}`);
    }
    const where = `WHERE ${conditions.join(' AND ')}`;
    const [dataRes, countRes] = await Promise.all([
        pool_1.default.query(`SELECT * FROM transactions ${where}
       ORDER BY orig_ts DESC LIMIT $${params.push(limit)} OFFSET $${params.push(offset)}`, params),
        pool_1.default.query(`SELECT COUNT(*) FROM transactions ${where}`, params.slice(0, -2)),
    ]);
    const total = parseInt(countRes.rows[0].count);
    return {
        data: dataRes.rows.map(rowToTransaction),
        total,
        page: query.page || 1,
        limit,
        totalPages: Math.ceil(total / limit),
    };
}
// Replaces COTRN01C (CICS CT01 - Transaction View)
async function getTransaction(transactionId) {
    const result = await pool_1.default.query('SELECT * FROM transactions WHERE transaction_id = $1', [transactionId]);
    return result.rows[0] ? rowToTransaction(result.rows[0]) : null;
}
// Replaces COTRN02C (CICS CT02 - Transaction Add) and COBIL00C (CB00 - Bill Payment)
// Posts a transaction and immediately applies it to the account balance
async function postTransaction(req) {
    const amount = new decimal_js_1.Decimal(req.amount);
    const transId = (0, uuid_1.v4)().replace(/-/g, '').substring(0, 16).toUpperCase();
    const now = new Date();
    return (0, pool_1.withTransaction)(async (client) => {
        // 1. Resolve card → account (replaces XREF-FILE random read via CARD-NUM)
        const xrefResult = await client.query('SELECT account_id FROM card_xref WHERE card_num_hash = $1', [req.cardNumHash]);
        if (xrefResult.rows.length === 0) {
            throw new Error('CARD_NOT_FOUND');
        }
        const accountId = String(xrefResult.rows[0].account_id);
        // 2. Lock account row and apply balance update (replaces ACCTFILE random read+write)
        await client.query('SELECT id FROM accounts WHERE account_id = $1 FOR UPDATE', [accountId]);
        const account = await (0, accountService_1.applyTransactionToAccount)(client, accountId, amount, req.typeCode);
        // 3. Check credit limit (business rule from CBTRN02C)
        if (req.typeCode !== '02' && req.typeCode !== '03' && req.typeCode !== '05') {
            if (account.currentBalance.lessThan(account.creditLimit.negated())) {
                // Rollback is automatic via withTransaction
                throw new Error('CREDIT_LIMIT_EXCEEDED');
            }
        }
        // 4. Write transaction record (replaces TRANSACT.VSAM indexed write)
        const txnResult = await client.query(`INSERT INTO transactions
         (transaction_id, type_code, category_code, source, description,
          amount, merchant_name, merchant_city, merchant_zip,
          card_num_hash, account_id, orig_ts, proc_ts, status)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,'POSTED')
       RETURNING *`, [
            transId,
            req.typeCode,
            req.categoryCode,
            req.source || 'ONLINE',
            req.description || null,
            amount.toString(),
            req.merchantName || null,
            req.merchantCity || null,
            req.merchantZip || null,
            req.cardNumHash,
            accountId,
            now,
            now,
        ]);
        // 5. Upsert transaction category balance (replaces TCATBALF VSAM)
        await client.query(`INSERT INTO transaction_category_balances
         (account_id, type_code, category_code, balance)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (account_id, type_code, category_code)
       DO UPDATE SET balance = transaction_category_balances.balance + $4,
                     updated_at = NOW()`, [accountId, req.typeCode, req.categoryCode, amount.toString()]);
        return rowToTransaction(txnResult.rows[0]);
    });
}
//# sourceMappingURL=transactionService.js.map