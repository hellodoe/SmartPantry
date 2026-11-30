/**
 * The HTTP application (Web `Request` in, `Response` out), shared by the Netlify `api`
 * function and the local dev server.
 *
 * - Every request gets a request id, returned in `x-request-id` and in error bodies.
 * - Bearer tokens are verified by the `AuthProvider`; the household is resolved from
 *   the user, never taken from the request (FR1.3).
 * - Bodies are validated with zod; invalid input is a 400 with `{ fields }` (NFR5).
 * - Domain errors map to their status; anything else is logged with the request id,
 *   reported to Sentry when configured, and answered with a generic Romanian message
 *   and no stack trace (NFR10).
 */
import { randomUUID } from 'node:crypto';
import { t } from '../../shared/i18n/ro.ts';
import { AppError, NotFoundError, UnauthorizedError, ValidationError } from '../errors.ts';
import type { Actor } from '../ports.ts';
import { json, validate } from './responses.ts';
import { Router, type Params } from './router.ts';
import { registerRoutes } from './routes.ts';
import type { AppDeps, Handler, RequestContext } from './types.ts';

export type { AppDeps, Handler, RequestContext };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ID_PARAMS = new Set(['id', 'itemId']);
const FUNCTION_PREFIX = '/.netlify/functions/api';

/** `/.netlify/functions/api/items` (redirect target) and `/api/items` both become `/api/items`. */
function normalizePath(pathname: string): string {
  if (pathname.startsWith(FUNCTION_PREFIX)) return `/api${pathname.slice(FUNCTION_PREFIX.length)}`;
  return pathname;
}

function readBearer(request: Request): string | null {
  const header = request.headers.get('authorization');
  const match = header ? /^Bearer\s+(.+)$/i.exec(header) : null;
  return match ? match[1]!.trim() : null;
}

function makeContext(request: Request, url: URL, params: Params, requestId: string, deps: AppDeps): RequestContext {
  let actorPromise: Promise<Actor> | null = null;
  const resolveActor = async (): Promise<Actor> => {
    const token = readBearer(request);
    if (!token) throw new UnauthorizedError();
    const user = await deps.auth.verify(token);
    if (!user) throw new UnauthorizedError();
    const householdId = await deps.repos.households.findForUser(user.userId);
    if (!householdId) throw new UnauthorizedError();
    return { userId: user.userId, householdId };
  };
  return {
    request,
    url,
    params,
    requestId,
    deps,
    services: deps.servicesFor(url.origin),
    actor: () => (actorPromise ??= resolveActor()),
    bearerToken: () => readBearer(request),
    async body(schema) {
      let parsed: unknown;
      try {
        const text = await request.text();
        parsed = text.length === 0 ? {} : JSON.parse(text);
      } catch {
        throw new ValidationError({ _: t('validation.invalid') });
      }
      return validate(schema, parsed);
    },
  };
}

function errorResponse(error: AppError, requestId: string): Response {
  const body: Record<string, unknown> = { error: t(error.messageKey), requestId };
  if (error.fields) body.fields = error.fields;
  return json(error.status, body, requestId);
}

export function createApp(deps: AppDeps): { handle(request: Request): Promise<Response> } {
  const router = registerRoutes(new Router<Handler>());

  async function handleUnexpected(error: unknown, request: Request, path: string, requestId: string): Promise<Response> {
    deps.logger.log('error', 'Unhandled API error', { requestId, method: request.method, path, error });
    try {
      await deps.reportError?.(error, requestId);
    } catch (reportFailure) {
      deps.logger.log('warn', 'Error reporting failed', { requestId, error: reportFailure });
    }
    return json(500, { error: t('errors.generic'), requestId }, requestId);
  }

  return {
    async handle(request) {
      const requestId = randomUUID();
      const url = new URL(request.url);
      const path = normalizePath(url.pathname);
      try {
        const match = router.match(request.method, path);
        if (!match) throw new NotFoundError();
        for (const [name, value] of Object.entries(match.params)) {
          if (ID_PARAMS.has(name) && !UUID.test(value)) throw new NotFoundError();
        }
        return await match.handler(makeContext(request, url, match.params, requestId, deps));
      } catch (error) {
        if (error instanceof AppError) return errorResponse(error, requestId);
        return handleUnexpected(error, request, path, requestId);
      }
    },
  };
}
