"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.listCardsByAccount = listCardsByAccount;
exports.getCardByHash = getCardByHash;
exports.updateCard = updateCard;
exports.resolveCardAccount = resolveCardAccount;
const pool_1 = __importDefault(require("../db/pool"));
function rowToCard(row) {
    return {
        id: Number(row.id),
        cardNumLast4: row.card_num_last4,
        cardNumHash: row.card_num_hash,
        accountId: String(row.account_id),
        embossedName: row.embossed_name || undefined,
        expiryDate: row.expiry_date ? new Date(row.expiry_date) : undefined,
        activeStatus: row.active_status,
        createdAt: new Date(row.created_at),
        updatedAt: new Date(row.updated_at),
    };
}
// Replaces COCRDLIC (CICS CCLI - Credit Card List)
async function listCardsByAccount(accountId, query) {
    const limit = Math.min(query.limit || 10, 100);
    const offset = ((query.page || 1) - 1) * limit;
    const [dataRes, countRes] = await Promise.all([
        pool_1.default.query(`SELECT * FROM cards WHERE account_id = $1 ORDER BY created_at DESC LIMIT $2 OFFSET $3`, [accountId, limit, offset]),
        pool_1.default.query('SELECT COUNT(*) FROM cards WHERE account_id = $1', [accountId]),
    ]);
    const total = parseInt(countRes.rows[0].count);
    return {
        data: dataRes.rows.map(rowToCard),
        total,
        page: query.page || 1,
        limit,
        totalPages: Math.ceil(total / limit),
    };
}
// Replaces COCRDSLC (CICS CCDL - Credit Card View/Detail)
async function getCardByHash(cardNumHash) {
    const result = await pool_1.default.query('SELECT * FROM cards WHERE card_num_hash = $1', [cardNumHash]);
    return result.rows[0] ? rowToCard(result.rows[0]) : null;
}
// Replaces COCRDUPC (CICS CCUP - Credit Card Update)
async function updateCard(cardNumHash, updates) {
    const fields = [];
    const params = [];
    if (updates.activeStatus !== undefined) {
        fields.push(`active_status = $${params.push(updates.activeStatus)}`);
    }
    if (updates.embossedName !== undefined) {
        fields.push(`embossed_name = $${params.push(updates.embossedName)}`);
    }
    if (updates.expiryDate !== undefined) {
        fields.push(`expiry_date = $${params.push(updates.expiryDate)}`);
    }
    if (fields.length === 0)
        return getCardByHash(cardNumHash);
    fields.push(`updated_at = NOW()`);
    params.push(cardNumHash);
    const result = await pool_1.default.query(`UPDATE cards SET ${fields.join(', ')} WHERE card_num_hash = $${params.length} RETURNING *`, params);
    return result.rows[0] ? rowToCard(result.rows[0]) : null;
}
// Look up card → account mapping (replaces VSAM XREF-FILE random read)
async function resolveCardAccount(cardNumHash) {
    const result = await pool_1.default.query('SELECT account_id FROM card_xref WHERE card_num_hash = $1', [cardNumHash]);
    return result.rows[0]?.account_id?.toString() ?? null;
}
//# sourceMappingURL=cardService.js.map