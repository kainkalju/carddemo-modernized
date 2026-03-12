"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
require("dotenv/config");
const pool_1 = require("./pool");
(async () => {
    try {
        console.log('Running database migrations...');
        await (0, pool_1.migrate)();
        console.log('Migrations complete.');
        process.exit(0);
    }
    catch (err) {
        console.error('Migration failed:', err);
        process.exit(1);
    }
})();
//# sourceMappingURL=migrate.js.map