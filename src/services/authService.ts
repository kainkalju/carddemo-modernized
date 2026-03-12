import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import crypto from 'crypto';
import pool from '../db/pool';
import { AuthPayload, LoginRequest, LoginResponse, User } from '../types';

const JWT_SECRET  = process.env.JWT_SECRET  || 'dev-secret-change-in-production';
const JWT_EXPIRES = process.env.JWT_EXPIRES_IN || '8h';

// Replaces COSGN00C (CICS CC00 transaction) - reads USRSEC VSAM file
export async function login(req: LoginRequest): Promise<LoginResponse> {
  const result = await pool.query<User & { password_hash: string }>(
    `SELECT id, user_id, first_name, last_name, user_type, password_hash
     FROM users WHERE user_id = $1`,
    [req.userId.trim().toUpperCase()]
  );

  if (result.rows.length === 0) {
    throw new Error('INVALID_CREDENTIALS');
  }

  const user = result.rows[0];
  const valid = await bcrypt.compare(req.password, user.password_hash);
  if (!valid) {
    throw new Error('INVALID_CREDENTIALS');
  }

  const payload: AuthPayload = {
    userId:   (user as any).user_id,
    userType: (user as any).user_type,
  };

  const token = jwt.sign(payload, JWT_SECRET, { expiresIn: JWT_EXPIRES } as any);

  return {
    token,
    user: {
      userId:    (user as any).user_id,
      firstName: (user as any).first_name,
      lastName:  (user as any).last_name,
      userType:  (user as any).user_type,
    } as any,
  };
}

export function verifyToken(token: string): AuthPayload {
  return jwt.verify(token, JWT_SECRET) as AuthPayload;
}

// Replaces CU01/COUSR01C - add user
export async function createUser(
  userId: string,
  firstName: string,
  lastName: string,
  password: string,
  userType: 'A' | 'U'
): Promise<void> {
  const hash = await bcrypt.hash(password, 12);
  await pool.query(
    `INSERT INTO users (user_id, first_name, last_name, password_hash, user_type)
     VALUES ($1, $2, $3, $4, $5)`,
    [userId.trim().toUpperCase(), firstName.trim(), lastName.trim(), hash, userType]
  );
}

// Replaces CU02/COUSR02C - update password
export async function changePassword(
  userId: string,
  oldPassword: string,
  newPassword: string
): Promise<void> {
  const result = await pool.query<{ password_hash: string }>(
    'SELECT password_hash FROM users WHERE user_id = $1',
    [userId]
  );
  if (result.rows.length === 0) throw new Error('USER_NOT_FOUND');

  const valid = await bcrypt.compare(oldPassword, result.rows[0].password_hash);
  if (!valid) throw new Error('INVALID_CREDENTIALS');

  const hash = await bcrypt.hash(newPassword, 12);
  await pool.query(
    'UPDATE users SET password_hash = $1, updated_at = NOW() WHERE user_id = $2',
    [hash, userId]
  );
}

// PCI-DSS: Hash sensitive data for lookup (SHA-256)
export function hashValue(value: string): string {
  return crypto.createHash('sha256').update(value).digest('hex');
}

// PCI-DSS: Encrypt field using AES-256-CBC
export function encryptField(plaintext: string): string {
  const key = Buffer.from(process.env.ENCRYPTION_KEY || '0'.repeat(64), 'hex');
  const iv  = crypto.randomBytes(16);
  const cipher = crypto.createCipheriv('aes-256-cbc', key, iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  return iv.toString('hex') + ':' + encrypted.toString('hex');
}

export function decryptField(ciphertext: string): string {
  const [ivHex, dataHex] = ciphertext.split(':');
  const key = Buffer.from(process.env.ENCRYPTION_KEY || '0'.repeat(64), 'hex');
  const iv  = Buffer.from(ivHex, 'hex');
  const decipher = crypto.createDecipheriv('aes-256-cbc', key, iv);
  const decrypted = Buffer.concat([decipher.update(Buffer.from(dataHex, 'hex')), decipher.final()]);
  return decrypted.toString('utf8');
}
