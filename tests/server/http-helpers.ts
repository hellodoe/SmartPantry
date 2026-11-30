/**
 * Builds the real HTTP app over a test fixture and sends Web `Request`s to it.
 */
import { vi } from 'vitest';
import { createApp } from '../../server/http/app.ts';
import { silentLogger } from '../../server/logger.ts';
import type { Services } from '../../server/services/index.ts';
import type { Fixture } from './fixtures.ts';

export interface TestApp {
  call(method: string, path: string, options?: { token?: string; body?: unknown }): Promise<{ status: number; body: any; headers: Headers }>;
  reportError: ReturnType<typeof vi.fn>;
}

export function buildApp(fixture: Fixture, services: Services = fixture.services): TestApp {
  const reportError = vi.fn(async () => {});
  const app = createApp({ auth: fixture.auth, repos: fixture.repos, servicesFor: () => services, logger: silentLogger, reportError });
  return {
    reportError,
    async call(method, path, options = {}) {
      const headers: Record<string, string> = {};
      if (options.token) headers.authorization = `Bearer ${options.token}`;
      if (options.body !== undefined) headers['content-type'] = 'application/json';
      const response = await app.handle(
        new Request(`https://pantry.example.test${path}`, {
          method,
          headers,
          body: options.body === undefined ? undefined : JSON.stringify(options.body),
        }),
      );
      const text = await response.text();
      return { status: response.status, body: text ? JSON.parse(text) : null, headers: response.headers };
    },
  };
}
