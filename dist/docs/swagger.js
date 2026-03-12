"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.swaggerSpec = void 0;
const swagger_jsdoc_1 = __importDefault(require("swagger-jsdoc"));
const path_1 = require("path");
const options = {
    definition: {
        openapi: '3.0.3',
        info: { title: 'CardDemo Modernized API', version: '1.0.0' },
    },
    // Base spec (info, servers, tags, components) from YAML + JSDoc from route files
    // In dev (ts-node) __dirname is src/docs → look for .ts route files.
    // In production (compiled) __dirname is dist/docs → look for .js route files.
    // List both globs; swagger-jsdoc silently skips patterns with no matches.
    apis: [
        (0, path_1.join)(__dirname, 'openapi.base.yaml'),
        (0, path_1.join)(__dirname, '../api/routes/*.ts'),
        (0, path_1.join)(__dirname, '../api/routes/*.js'),
    ],
};
exports.swaggerSpec = (0, swagger_jsdoc_1.default)(options);
//# sourceMappingURL=swagger.js.map