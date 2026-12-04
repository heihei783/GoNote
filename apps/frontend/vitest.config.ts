import { defineConfig } from 'vitest/config';

/**
 * Unit tests run the real SQL (schema.sql + LocalVault) against `node:sqlite`,
 * which is the same engine family the phone runs. No mocks, no fake ORM.
 */
export default defineConfig({
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
    testTimeout: 20000,
  },
});
