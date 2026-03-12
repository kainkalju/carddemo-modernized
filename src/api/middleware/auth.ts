import { Request, Response, NextFunction } from 'express';
import { verifyToken } from '../../services/authService';
import { AuthPayload } from '../../types';

declare global {
  namespace Express {
    interface Request {
      user?: AuthPayload;
    }
  }
}

// Replaces RACF transaction authorization checks in CICS programs
export function requireAuth(req: Request, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization;
  if (!authHeader?.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'UNAUTHORIZED' });
  }

  try {
    req.user = verifyToken(authHeader.slice(7));
    next();
  } catch {
    res.status(401).json({ error: 'INVALID_TOKEN' });
  }
}

// Replaces CICS admin-only resource profile checks (e.g. COADM01C)
export function requireAdmin(req: Request, res: Response, next: NextFunction) {
  if (req.user?.userType !== 'A') {
    return res.status(403).json({ error: 'FORBIDDEN' });
  }
  next();
}

// Audit log helper (PCI-DSS requirement)
export async function auditLog(
  pool: import('pg').Pool,
  req: Request,
  action: string,
  resourceType: string,
  resourceId?: string,
  details?: object
) {
  try {
    await pool.query(
      `INSERT INTO audit_logs (user_id, action, resource_type, resource_id, ip_address, details)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [
        req.user?.userId || null,
        action,
        resourceType,
        resourceId || null,
        req.ip,
        details ? JSON.stringify(details) : null,
      ]
    );
  } catch {
    // Audit failures must not crash the request
  }
}
