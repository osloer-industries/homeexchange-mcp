// Tooling rationale: ADR 0009 (template docs/adr/0009-tooling-and-quality-gate-stack.md)
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    globalSetup: ['scripts/vitest-global-setup.mjs'],
    isolate: true,
    fileParallelism: false,
    include: [
      'src/**/*.test.ts',
      'scripts/**/*.test.ts',
      'scripts/**/*.test.mts',
      'packages/eslint-sonarjs/**/*.test.mjs',
    ],
    coverage: {
      provider: 'v8',
      reporter: ['text', 'lcov'],
      include: ['src/**/*.ts'],
      exclude: ['src/**/*.test.ts', 'src/**/*.spec.ts', 'test-support/**'],
      thresholds: {
        branches: 80,
        functions: 80,
        lines: 80,
        statements: 80,
      },
    },
  },
});