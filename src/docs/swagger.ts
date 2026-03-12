import swaggerJsdoc from 'swagger-jsdoc';
import { join } from 'path';

const options: swaggerJsdoc.Options = {
  definition: {
    openapi: '3.0.3',
    info: { title: 'CardDemo Modernized API', version: '1.0.0' },
  },
  // Base spec (info, servers, tags, components) from YAML + JSDoc from route files
  // In dev (ts-node) __dirname is src/docs → look for .ts route files.
  // In production (compiled) __dirname is dist/docs → look for .js route files.
  // List both globs; swagger-jsdoc silently skips patterns with no matches.
  apis: [
    join(__dirname, 'openapi.base.yaml'),
    join(__dirname, '../api/routes/*.ts'),
    join(__dirname, '../api/routes/*.js'),
  ],
};

export const swaggerSpec = swaggerJsdoc(options);
