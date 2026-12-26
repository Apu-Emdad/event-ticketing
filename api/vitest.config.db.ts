import { defineConfig } from 'vitest/config';

// needs a migrated PostgreSQL; tests remove the rows they create
export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    globals: true,
    root: './',
    include: ['**/*.db-spec.ts'],
    testTimeout: 60_000,
    hookTimeout: 60_000,
  },
});
