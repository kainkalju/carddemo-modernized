"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.login = login;
exports.verifyToken = verifyToken;
exports.createUser = createUser;
exports.changePassword = changePassword;
exports.hashValue = hashValue;
exports.encryptField = encryptField;
exports.decryptField = decryptField;
const bcryptjs_1 = __importDefault(require("bcryptjs"));
const jsonwebtoken_1 = __importDefault(require("jsonwebtoken"));
const crypto_1 = __importDefault(require("crypto"));
const pool_1 = __importDefault(require("../db/pool"));
const JWT_SECRET = process.env.JWT_SECRET || 'dev-secret-change-in-production';
const JWT_EXPIRES = process.env.JWT_EXPIRES_IN || '8h';
// Replaces COSGN00C (CICS CC00 transaction) - reads USRSEC VSAM file
async function login(req) {
    const result = await pool_1.default.query(`SELECT id, user_id, first_name, last_name, user_type, password_hash
     FROM users WHERE user_id = $1`, [req.userId.trim().toUpperCase()]);
    if (result.rows.length === 0) {
        throw new Error('INVALID_CREDENTIALS');
    }
    const user = result.rows[0];
    const valid = await bcryptjs_1.default.compare(req.password, user.password_hash);
    if (!valid) {
        throw new Error('INVALID_CREDENTIALS');
    }
    const payload = {
        userId: user.user_id,
        userType: user.user_type,
    };
    const token = jsonwebtoken_1.default.sign(payload, JWT_SECRET, { expiresIn: JWT_EXPIRES });
    return {
        token,
        user: {
            userId: user.user_id,
            firstName: user.first_name,
            lastName: user.last_name,
            userType: user.user_type,
        },
    };
}
function verifyToken(token) {
    return jsonwebtoken_1.default.verify(token, JWT_SECRET);
}
// Replaces CU01/COUSR01C - add user
async function createUser(userId, firstName, lastName, password, userType) {
    const hash = await bcryptjs_1.default.hash(password, 12);
    await pool_1.default.query(`INSERT INTO users (user_id, first_name, last_name, password_hash, user_type)
     VALUES ($1, $2, $3, $4, $5)`, [userId.trim().toUpperCase(), firstName.trim(), lastName.trim(), hash, userType]);
}
// Replaces CU02/COUSR02C - update password
async function changePassword(userId, oldPassword, newPassword) {
    const result = await pool_1.default.query('SELECT password_hash FROM users WHERE user_id = $1', [userId]);
    if (result.rows.length === 0)
        throw new Error('USER_NOT_FOUND');
    const valid = await bcryptjs_1.default.compare(oldPassword, result.rows[0].password_hash);
    if (!valid)
        throw new Error('INVALID_CREDENTIALS');
    const hash = await bcryptjs_1.default.hash(newPassword, 12);
    await pool_1.default.query('UPDATE users SET password_hash = $1, updated_at = NOW() WHERE user_id = $2', [hash, userId]);
}
// PCI-DSS: Hash sensitive data for lookup (SHA-256)
function hashValue(value) {
    return crypto_1.default.createHash('sha256').update(value).digest('hex');
}
// PCI-DSS: Encrypt field using AES-256-CBC
function encryptField(plaintext) {
    const key = Buffer.from(process.env.ENCRYPTION_KEY || '0'.repeat(64), 'hex');
    const iv = crypto_1.default.randomBytes(16);
    const cipher = crypto_1.default.createCipheriv('aes-256-cbc', key, iv);
    const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
    return iv.toString('hex') + ':' + encrypted.toString('hex');
}
function decryptField(ciphertext) {
    const [ivHex, dataHex] = ciphertext.split(':');
    const key = Buffer.from(process.env.ENCRYPTION_KEY || '0'.repeat(64), 'hex');
    const iv = Buffer.from(ivHex, 'hex');
    const decipher = crypto_1.default.createDecipheriv('aes-256-cbc', key, iv);
    const decrypted = Buffer.concat([decipher.update(Buffer.from(dataHex, 'hex')), decipher.final()]);
    return decrypted.toString('utf8');
}
//# sourceMappingURL=authService.js.map