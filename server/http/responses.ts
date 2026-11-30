/**
 * Response and validation helpers for the HTTP layer.
 */
import type { z } from 'zod';
import { fieldErrors } from '../../shared/schemas.ts';
import { ValidationError } from '../errors.ts';

export function json(status: number, body: unknown, requestId: string): Response {
  return new Response(body === undefined ? null : JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'x-request-id': requestId, 'cache-control': 'no-store' },
  });
}

export function noContent(requestId: string): Response {
  return new Response(null, { status: 204, headers: { 'x-request-id': requestId } });
}

/** Validates any value with a schema, throwing a field-level 400 (NFR5). */
export function validate<S extends z.ZodType>(schema: S, input: unknown): z.infer<S> {
  const result = schema.safeParse(input);
  if (!result.success) throw new ValidationError(fieldErrors(result.error, input));
  return result.data;
}
