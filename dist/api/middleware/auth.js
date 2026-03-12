"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.requireAuth = requireAuth;
exports.requireAdmin = requireAdmin;
exports.auditLog = auditLog;
const authService_1 = require("../../services/authService");
// Replaces RACF transaction authorization checks in CICS programs
function requireAuth(req, res, next) {
    const authHeader = req.headers.authorization;
    if (!authHeader?.startsWith('Bearer ')) {
        return res.status(401).json({ error: 'UNAUTHORIZED' });
    }
    try {
        req.user = (0, authService_1.verifyToken)(authHeader.slice(7));
        next();
    }
    catch {
        res.status(401).json({ error: 'INVALID_TOKEN' });
    }
}
// Replaces CICS admin-only resource profile checks (e.g. COADM01C)
function requireAdmin(req, res, next) {
    if (req.user?.userType !== 'A') {
        return res.status(403).json({ error: 'FORBIDDEN' });
    }
    next();
}
// Audit log helper (PCI-DSS requirement)
async function auditLog(pool, req, action, resourceType, resourceId, details) {
    try {
        await pool.query(`INSERT INTO audit_logs (user_id, action, resource_type, resource_id, ip_address, details)
       VALUES ($1, $2, $3, $4, $5, $6)`, [
            req.user?.userId || null,
            action,
            resourceType,
            resourceId || null,
            req.ip,
            details ? JSON.stringify(details) : null,
        ]);
    }
    catch {
        // Audit failures must not crash the request
    }
}
//# sourceMappingURL=auth.js.map