import { Request, Response, NextFunction } from 'express';
import { AuthPayload } from '../../types';
declare global {
    namespace Express {
        interface Request {
            user?: AuthPayload;
        }
    }
}
export declare function requireAuth(req: Request, res: Response, next: NextFunction): Response<any, Record<string, any>> | undefined;
export declare function requireAdmin(req: Request, res: Response, next: NextFunction): Response<any, Record<string, any>> | undefined;
export declare function auditLog(pool: import('pg').Pool, req: Request, action: string, resourceType: string, resourceId?: string, details?: object): Promise<void>;
//# sourceMappingURL=auth.d.ts.map