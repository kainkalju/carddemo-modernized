import { Pool, PoolClient } from 'pg';
declare const pool: Pool;
export declare function migrate(): Promise<void>;
export declare function withTransaction<T>(fn: (client: PoolClient) => Promise<T>): Promise<T>;
export default pool;
//# sourceMappingURL=pool.d.ts.map