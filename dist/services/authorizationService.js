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
exports.processAuthorization = processAuthorization;
exports.getAuthorizationSummary = getAuthorizationSummary;
exports.listAuthorizationDetails = listAuthorizationDetails;
exports.getAuthorizationDetail = getAuthorizationDetail;
exports.markFraud = markFraud;
const decimal_js_1 = require("decimal.js");
const crypto_1 = require("crypto");
const pool_1 = __importStar(require("../db/pool"));
const authService_1 = require("./authService");
// Generate a random 6-char alphanumeric approval code
function generateAuthId() {
    return (0, crypto_1.randomBytes)(3).toString('hex').toUpperCase();
}
async function processAuthorization(req) {
    const cardNumHash = (0, authService_1.hashValue)(req.cardNum);
    const amount = new decimal_js_1.Decimal(req.transactionAmt);
    return (0, pool_1.withTransaction)(async (client) => {
        // 1. Resolve card → account (replaces CARDAIX AIX VSAM lookup)
        const cardRow = await client.query(`SELECT c.card_num_last4, c.active_status AS card_status, c.account_id
       FROM cards c WHERE c.card_num_hash = $1`, [cardNumHash]);
        if (cardRow.rows.length === 0) {
            return buildDeclineResponse(req, 'A', ''); // card not found → not active
        }
        const card = cardRow.rows[0];
        const accountId = card.account_id;
        // 2. Check card active status ('A' = active, anything else = inactive/blocked)
        if (card.card_status !== 'A') {
            await recordDecision(client, req, accountId, cardNumHash, 'DEC', 'A', null);
            return buildDeclineResponse(req, 'A', card.card_num_last4);
        }
        // 3. Read account (replaces ACCTDAT VSAM read, FOR UPDATE locks row)
        const acctRow = await client.query(`SELECT account_id, active_status, current_balance, credit_limit
       FROM accounts WHERE account_id = $1 FOR UPDATE`, [accountId]);
        if (acctRow.rows.length === 0) {
            await recordDecision(client, req, accountId, cardNumHash, 'DEC', 'C', null);
            return buildDeclineResponse(req, 'C', card.card_num_last4);
        }
        const acct = acctRow.rows[0];
        // 4. Check account closed ('A' = active, 'C' = closed)
        if (acct.active_status !== 'A') {
            await recordDecision(client, req, accountId, cardNumHash, 'DEC', 'C', null);
            return buildDeclineResponse(req, 'C', card.card_num_last4);
        }
        // 5. Check for existing fraud flag on this card
        const fraudRow = await client.query(`SELECT id FROM authorization_details
       WHERE card_num_hash = $1 AND auth_fraud = 'F'
       LIMIT 1`, [cardNumHash]);
        if (fraudRow.rows.length > 0) {
            await recordDecision(client, req, accountId, cardNumHash, 'DEC', 'F', null);
            return buildDeclineResponse(req, 'F', card.card_num_last4);
        }
        // 6. Check available credit (replaces credit limit check in COPAUA0C)
        const currentBalance = new decimal_js_1.Decimal(acct.current_balance);
        const creditLimit = new decimal_js_1.Decimal(acct.credit_limit);
        const available = creditLimit.plus(currentBalance); // balance is negative when in debt
        if (amount.greaterThan(available)) {
            await recordDecision(client, req, accountId, cardNumHash, 'DEC', 'I', null);
            return buildDeclineResponse(req, 'I', card.card_num_last4);
        }
        // 7. Approve — generate auth code and hold funds
        const authIdCode = generateAuthId();
        // Hold against credit balance (pre-auth hold, does not post yet)
        await client.query(`UPDATE accounts
       SET current_balance = current_balance - $1, updated_at = NOW()
       WHERE account_id = $2`, [amount.toString(), accountId]);
        await recordDecision(client, req, accountId, cardNumHash, 'APP', '', authIdCode, amount);
        // 8. Upsert authorization summary totals
        await client.query(`INSERT INTO authorization_summaries
         (account_id, credit_balance, approved_auth_cnt, approved_auth_amt, updated_at)
       VALUES ($1, $2, 1, $3, NOW())
       ON CONFLICT (account_id) DO UPDATE SET
         credit_balance    = authorization_summaries.credit_balance + $2,
         approved_auth_cnt = authorization_summaries.approved_auth_cnt + 1,
         approved_auth_amt = authorization_summaries.approved_auth_amt + $3,
         updated_at        = NOW()`, [accountId, amount.toString(), amount.toString()]);
        return {
            cardNum: card.card_num_last4,
            transactionId: req.transactionId,
            authIdCode,
            authRespCode: '00',
            authRespReason: '',
            approvedAmt: amount.toFixed(2),
        };
    });
}
async function recordDecision(client, req, accountId, cardNumHash, decision, reason, authIdCode, approvedAmt) {
    const respCode = decision === 'APP' ? '00' : '05';
    const matchStatus = decision === 'APP' ? 'P' : 'D';
    await client.query(`INSERT INTO authorization_details
       (account_id, card_num_hash, auth_date, auth_time, auth_type,
        card_expiry_date, message_type, message_source,
        auth_id_code, auth_resp_code, auth_resp_reason,
        processing_code, transaction_amt, approved_amt,
        merchant_category, acquirer_country, pos_entry_mode,
        merchant_id, merchant_name, merchant_city, merchant_state,
        merchant_zip, transaction_id, match_status)
     VALUES
       ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,
        $18,$19,$20,$21,$22,$23,$24)`, [
        accountId, cardNumHash,
        req.authDate, req.authTime,
        req.authType, req.cardExpiryDate,
        req.messageType, req.messageSource,
        authIdCode ?? '', respCode, reason,
        req.processingCode, req.transactionAmt,
        approvedAmt?.toFixed(2) ?? '0.00',
        req.merchantCategoryCode, req.acquirerCountryCode,
        req.posEntryMode, req.merchantId, req.merchantName,
        req.merchantCity, req.merchantState, req.merchantZip,
        req.transactionId, matchStatus,
    ]);
    if (decision === 'DEC') {
        const amount = new decimal_js_1.Decimal(req.transactionAmt);
        await client.query(`INSERT INTO authorization_summaries
         (account_id, declined_auth_cnt, declined_auth_amt, updated_at)
       VALUES ($1, 1, $2, NOW())
       ON CONFLICT (account_id) DO UPDATE SET
         declined_auth_cnt = authorization_summaries.declined_auth_cnt + 1,
         declined_auth_amt = authorization_summaries.declined_auth_amt + $2,
         updated_at        = NOW()`, [accountId, amount.toString()]);
    }
}
function buildDeclineResponse(req, reason, last4) {
    return {
        cardNum: last4 || req.cardNum.slice(-4),
        transactionId: req.transactionId,
        authIdCode: '',
        authRespCode: '05',
        authRespReason: reason,
        approvedAmt: '0.00',
    };
}
// ── View functions (replaces COPAUS0C/1C) ─────────────────────────────────
async function getAuthorizationSummary(accountId) {
    const row = await pool_1.default.query(`SELECT s.*,
            a.active_status AS account_status,
            c.first_name || ' ' || c.last_name AS customer_name
     FROM authorization_summaries s
     JOIN accounts  a ON a.account_id  = s.account_id
     LEFT JOIN customers c ON c.customer_id = s.customer_id
     WHERE s.account_id = $1`, [accountId]);
    return row.rows[0] ?? null;
}
async function listAuthorizationDetails(accountId, limit = 50, offset = 0) {
    const rows = await pool_1.default.query(`SELECT id, auth_date, auth_time, auth_type,
            auth_id_code, auth_resp_code, auth_resp_reason,
            transaction_amt, approved_amt,
            merchant_name, merchant_city, merchant_state,
            transaction_id, match_status, auth_fraud, fraud_report_date,
            created_at
     FROM authorization_details
     WHERE account_id = $1
     ORDER BY created_at DESC
     LIMIT $2 OFFSET $3`, [accountId, limit, offset]);
    const count = await pool_1.default.query('SELECT COUNT(*) FROM authorization_details WHERE account_id = $1', [accountId]);
    return {
        data: rows.rows,
        total: parseInt(count.rows[0].count, 10),
        limit,
        offset,
    };
}
async function getAuthorizationDetail(id) {
    const row = await pool_1.default.query('SELECT * FROM authorization_details WHERE id = $1', [id]);
    return row.rows[0] ?? null;
}
// Replaces COPAUS2C fraud marking functionality
async function markFraud(id, fraud) {
    const date = new Date().toISOString().slice(0, 10).replace(/-/g, '');
    const result = await pool_1.default.query(`UPDATE authorization_details
     SET auth_fraud = $1, fraud_report_date = $2
     WHERE id = $3`, [fraud ? 'F' : 'R', fraud ? date : null, id]);
    return (result.rowCount ?? 0) > 0;
}
//# sourceMappingURL=authorizationService.js.map