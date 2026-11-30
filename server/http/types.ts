/**
 * Types shared by the HTTP app and its routes.
 */
import type { z } from 'zod';
import type { Logger } from '../logger.ts';
import type { Actor, AuthProvider, Repositories } from '../ports.ts';
import type { Services } from '../services/index.ts';
import type { Params } from './router.ts';

export interface AppDeps {
  auth: AuthProvider;
  repos: Repositories;
  /** Builds the services for one request (the origin lets jobs call background functions). */
  servicesFor(origin: string): Services;
  logger: Logger;
  /** Reports an unexpected error to monitoring (Sentry) when configured. */
  reportError?(error: unknown, requestId: string): Promise<void>;
}

export interface RequestContext {
  request: Request;
  url: URL;
  params: Params;
  requestId: string;
  services: Services;
  deps: AppDeps;
  /** The authenticated caller; throws 401 when there is no valid session. */
  actor(): Promise<Actor>;
  bearerToken(): string | null;
  /** Parses the JSON body and validates it with `schema`. */
  body<S extends z.ZodType>(schema: S): Promise<z.infer<S>>;
}

export type Handler = (ctx: RequestContext) => Promise<Response>;
