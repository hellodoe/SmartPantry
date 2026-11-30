import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

/**
 * Test runner configuration.
 * - `tests/shared/**` and `tests/server/**` run in Node.
 * - `tests/web/**` run in jsdom with the jest-dom matchers.
 * No coverage threshold is configured: the poc scope sets no floor.
 */
export default defineConfig({
  test: {
    projects: [
      {
        test: {
          name: 'node',
          environment: 'node',
          include: ['tests/shared/**/*.test.ts', 'tests/server/**/*.test.ts'],
        },
      },
      {
        plugins: [react()],
        test: {
          name: 'web',
          environment: 'jsdom',
          include: ['tests/web/**/*.test.{ts,tsx}'],
          setupFiles: ['tests/setup-web.ts'],
        },
      },
    ],
  },
});
