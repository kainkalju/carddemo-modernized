"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const pino_1 = __importDefault(require("pino"));
const app_1 = __importDefault(require("./app"));
const pool_1 = require("./db/pool");
const PORT = parseInt(process.env.PORT || '3000');
const logger = (0, pino_1.default)({ level: process.env.LOG_LEVEL || 'info' });
async function start() {
    try {
        await (0, pool_1.migrate)();
        logger.info('Database schema applied');
    }
    catch (err) {
        logger.error({ err }, 'Failed to apply database schema');
        process.exit(1);
    }
    app_1.default.listen(PORT, () => {
        logger.info({ port: PORT }, 'CardDemo API listening');
    });
}
start();
//# sourceMappingURL=server.js.map