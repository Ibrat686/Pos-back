import { defineWorkspace } from 'vitest/config';

export default defineWorkspace([
  // Unit tests
  {
    test: {
      name: 'unit',
      include: ['tests/unit/**/*.test.ts'],
      globals: true,
      environment: 'node',
    },
  },
  // Integration tests
  {
    test: {
      name: 'integration',
      include: ['tests/integration/**/*.test.ts'],
      globals: true,
      environment: 'node',
      testTimeout: 30000,
    },
  },
  // Sync tests
  {
    test: {
      name: 'sync',
      include: ['tests/sync/**/*.test.ts'],
      globals: true,
      environment: 'node',
      testTimeout: 15000,
    },
  },
]);
