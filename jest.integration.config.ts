import type { Config } from 'jest';

const config: Config = {
  preset:          'ts-jest',
  testEnvironment: 'node',
  roots:           ['<rootDir>/tests/integration'],
  testMatch:       ['**/*.test.ts'],
  testTimeout:     20000,
  globalSetup:    './tests/integration/helpers/setup.ts',
  globalTeardown: './tests/integration/helpers/teardown.ts',
  setupFiles:     ['./tests/integration/helpers/env.ts'],
};

export default config;
