/**
 * Shared `vi.mock` factory for `web/src/api.ts`: keeps the real `ApiError` class and
 * replaces every `api` method with a spy, so components never reach a server.
 */
import { vi } from 'vitest';

type ApiModule = typeof import('../../web/src/api.ts');

export async function mockApiModule(importOriginal: () => Promise<ApiModule>): Promise<ApiModule> {
  const actual = await importOriginal();
  const api = Object.fromEntries(Object.keys(actual.api).map((key) => [key, vi.fn()])) as unknown as ApiModule['api'];
  return { ...actual, api };
}
