/**
 * API routes (FR1-FR8). Every handler validates its input at this boundary and calls a
 * service with the authenticated actor; ids in paths are checked against the actor's
 * household inside the services and repositories (FR1.3, NFR4).
 */
import { RECEIPT_UPLOAD_MAX_BODY_BYTES, RECEIPT_UPLOAD_MAX_BYTES } from '../../shared/domain.ts';
import { t } from '../../shared/i18n/ro.ts';
import {
  addMissingSchema,
  deleteAccountSchema,
  foodItemCreateSchema,
  foodItemUpdateSchema,
  itemFilterSchema,
  loginSchema,
  mealRequestSchema,
  planSchema,
  receiptConfirmSchema,
  receiptUploadBodySchema,
  refreshSchema,
  shoppingItemCreateSchema,
  shoppingItemPatchSchema,
  shoppingListCreateSchema,
  useItemSchema,
} from '../../shared/schemas.ts';
import type { Session } from '../../shared/types.ts';
import { UnauthorizedError, ValidationError } from '../errors.ts';
import { InvalidCredentialsError, type LoginResult } from '../ports.ts';
import { json, noContent, validate } from './responses.ts';
import type { Router } from './router.ts';
import type { Handler, RequestContext } from './types.ts';

const BASE64 = /^[A-Za-z0-9+/]+={0,2}$/;

const param = (ctx: RequestContext, name: string): string => ctx.params[name]!;
const toSession = (result: LoginResult): Session => ({
  accessToken: result.accessToken,
  refreshToken: result.refreshToken,
  expiresIn: result.expiresIn,
});

// --- Auth (FR1.1) ----------------------------------------------------------

const login: Handler = async (ctx) => {
  const input = await ctx.body(loginSchema);
  let result: LoginResult;
  try {
    result = await ctx.deps.auth.login(input.email, input.password);
  } catch (error) {
    if (error instanceof InvalidCredentialsError) throw new UnauthorizedError('login.invalidCredentials');
    throw error;
  }
  const householdId = await ctx.deps.repos.households.findForUser(result.userId);
  if (!householdId) {
    ctx.deps.logger.log('warn', 'Login refused: user has no household', { requestId: ctx.requestId });
    throw new UnauthorizedError('login.invalidCredentials');
  }
  await ctx.services.events.recordFirstLogin({ userId: result.userId, householdId });
  return json(200, toSession(result), ctx.requestId);
};

const refresh: Handler = async (ctx) => {
  const input = await ctx.body(refreshSchema);
  try {
    return json(200, toSession(await ctx.deps.auth.refresh(input.refreshToken)), ctx.requestId);
  } catch (error) {
    if (error instanceof InvalidCredentialsError) throw new UnauthorizedError();
    throw error;
  }
};

const logout: Handler = async (ctx) => {
  await ctx.actor();
  await ctx.deps.auth.logout(ctx.bearerToken()!);
  return noContent(ctx.requestId);
};

// --- Receipt upload body (FR3.1) --------------------------------------------

/**
 * Review R-01: the web app shrinks photos to at most `RECEIPT_UPLOAD_MAX_BYTES` before
 * upload. A body over `RECEIPT_UPLOAD_MAX_BODY_BYTES` (a client that skips that step) is
 * rejected with the FR3.1 message before it is parsed; the decoded photo is then checked
 * against `RECEIPT_UPLOAD_MAX_BYTES`, so it never fails later at the AI image limit.
 */
const receiptTooLarge = (field: 'file' | 'data') => new ValidationError({ [field]: t('receipt.badFormat') });

async function readReceiptBody(ctx: RequestContext, field: 'file' | 'data'): Promise<ArrayBuffer> {
  const declared = Number(ctx.request.headers.get('content-length'));
  if (Number.isFinite(declared) && declared > RECEIPT_UPLOAD_MAX_BODY_BYTES) throw receiptTooLarge(field);
  const raw = await ctx.request.arrayBuffer();
  if (raw.byteLength > RECEIPT_UPLOAD_MAX_BODY_BYTES) throw receiptTooLarge(field);
  return raw;
}

function checkPhotoSize(bytes: Uint8Array, field: 'file' | 'data'): Uint8Array {
  if (bytes.byteLength > RECEIPT_UPLOAD_MAX_BYTES) throw receiptTooLarge(field);
  return bytes;
}

async function readReceiptFile(ctx: RequestContext): Promise<{ mediaType: string; bytes: Uint8Array }> {
  const contentType = ctx.request.headers.get('content-type') ?? '';
  if (contentType.startsWith('multipart/form-data')) {
    const raw = await readReceiptBody(ctx, 'file');
    let file: FormDataEntryValue | null;
    try {
      file = (await new Response(raw, { headers: { 'content-type': contentType } }).formData()).get('file');
    } catch {
      throw new ValidationError({ file: t('validation.receiptType') });
    }
    if (!file || typeof file === 'string') throw new ValidationError({ file: t('validation.required') });
    return { mediaType: file.type, bytes: checkPhotoSize(new Uint8Array(await file.arrayBuffer()), 'file') };
  }
  const raw = await readReceiptBody(ctx, 'data');
  let parsed: unknown;
  try {
    const text = new TextDecoder().decode(raw);
    parsed = text.length === 0 ? {} : JSON.parse(text);
  } catch {
    throw new ValidationError({ _: t('validation.invalid') });
  }
  const body = validate(receiptUploadBodySchema, parsed);
  const data = body.data.replace(/^data:[^;]+;base64,/, '').replace(/\s/g, '');
  if (!BASE64.test(data)) throw new ValidationError({ data: t('validation.receiptType') });
  return { mediaType: body.mediaType, bytes: checkPhotoSize(new Uint8Array(Buffer.from(data, 'base64')), 'data') };
}

// --- Route table -----------------------------------------------------------

export function registerRoutes(router: Router<Handler>): Router<Handler> {
  return (
    router
      .add('POST', '/api/auth/login', login)
      .add('POST', '/api/auth/refresh', refresh)
      .add('POST', '/api/auth/logout', logout)

      // Inventory (FR2, FR4)
      .add('GET', '/api/items/use-soon', async (ctx) => json(200, await ctx.services.inventory.useSoon(await ctx.actor()), ctx.requestId))
      .add('GET', '/api/items', async (ctx) => {
        const filter = validate(itemFilterSchema, Object.fromEntries(ctx.url.searchParams));
        return json(200, await ctx.services.inventory.list(await ctx.actor(), filter), ctx.requestId);
      })
      .add('POST', '/api/items', async (ctx) => {
        const actor = await ctx.actor();
        return json(201, await ctx.services.inventory.add(actor, await ctx.body(foodItemCreateSchema)), ctx.requestId);
      })
      .add('PATCH', '/api/items/:id', async (ctx) => {
        const actor = await ctx.actor();
        return json(200, await ctx.services.inventory.update(actor, param(ctx, 'id'), await ctx.body(foodItemUpdateSchema)), ctx.requestId);
      })
      .add('DELETE', '/api/items/:id', async (ctx) => {
        await ctx.services.inventory.remove(await ctx.actor(), param(ctx, 'id'));
        return noContent(ctx.requestId);
      })
      .add('POST', '/api/items/:id/consume', async (ctx) =>
        json(200, await ctx.services.inventory.consume(await ctx.actor(), param(ctx, 'id')), ctx.requestId),
      )
      .add('POST', '/api/items/:id/use', async (ctx) => {
        const actor = await ctx.actor();
        const { quantity } = await ctx.body(useItemSchema);
        return json(200, await ctx.services.inventory.usePart(actor, param(ctx, 'id'), quantity), ctx.requestId);
      })
      .add('POST', '/api/items/:id/discard', async (ctx) =>
        json(200, await ctx.services.inventory.discard(await ctx.actor(), param(ctx, 'id')), ctx.requestId),
      )

      // Receipts (FR3)
      .add('POST', '/api/receipts', async (ctx) => {
        const actor = await ctx.actor();
        return json(201, await ctx.services.receipts.upload(actor, await readReceiptFile(ctx)), ctx.requestId);
      })
      .add('GET', '/api/receipts/:id', async (ctx) => json(200, await ctx.services.receipts.get(await ctx.actor(), param(ctx, 'id')), ctx.requestId))
      .add('POST', '/api/receipts/:id/confirm', async (ctx) => {
        const actor = await ctx.actor();
        const input = await ctx.body(receiptConfirmSchema);
        return json(200, await ctx.services.receipts.confirm(actor, param(ctx, 'id'), input), ctx.requestId);
      })
      .add('POST', '/api/receipts/:id/discard', async (ctx) =>
        json(200, await ctx.services.receipts.discard(await ctx.actor(), param(ctx, 'id')), ctx.requestId),
      )

      // Meal ideas (FR5)
      .add('POST', '/api/meals', async (ctx) => {
        const actor = await ctx.actor();
        return json(201, await ctx.services.meals.request(actor, await ctx.body(mealRequestSchema)), ctx.requestId);
      })
      .add('GET', '/api/meals/:id', async (ctx) => json(200, await ctx.services.meals.get(await ctx.actor(), param(ctx, 'id')), ctx.requestId))
      .add('POST', '/api/meals/:id/cook', async (ctx) => {
        await ctx.services.meals.markCooking(await ctx.actor(), param(ctx, 'id'));
        return noContent(ctx.requestId);
      })
      .add('POST', '/api/meals/:id/add-missing', async (ctx) => {
        const actor = await ctx.actor();
        const input = await ctx.body(addMissingSchema);
        return json(200, await ctx.services.meals.addMissing(actor, param(ctx, 'id'), input), ctx.requestId);
      })

      // Shopping lists (FR6)
      .add('GET', '/api/lists', async (ctx) => json(200, await ctx.services.shopping.lists(await ctx.actor()), ctx.requestId))
      .add('POST', '/api/lists', async (ctx) => {
        const actor = await ctx.actor();
        const { name } = await ctx.body(shoppingListCreateSchema);
        return json(201, await ctx.services.shopping.createList(actor, name), ctx.requestId);
      })
      .add('GET', '/api/lists/:id', async (ctx) => json(200, await ctx.services.shopping.getList(await ctx.actor(), param(ctx, 'id')), ctx.requestId))
      .add('POST', '/api/lists/:id/items', async (ctx) => {
        const actor = await ctx.actor();
        const input = await ctx.body(shoppingItemCreateSchema);
        return json(201, await ctx.services.shopping.addItem(actor, param(ctx, 'id'), input), ctx.requestId);
      })
      .add('PATCH', '/api/lists/:id/items/:itemId', async (ctx) => {
        const actor = await ctx.actor();
        const input = await ctx.body(shoppingItemPatchSchema);
        return json(200, await ctx.services.shopping.updateItem(actor, param(ctx, 'id'), param(ctx, 'itemId'), input), ctx.requestId);
      })
      .add('DELETE', '/api/lists/:id/items/:itemId', async (ctx) => {
        await ctx.services.shopping.removeItem(await ctx.actor(), param(ctx, 'id'), param(ctx, 'itemId'));
        return noContent(ctx.requestId);
      })

      // Plans (FR7)
      .add('GET', '/api/plans', async (ctx) => {
        await ctx.actor();
        return json(200, ctx.services.plans.catalogue(), ctx.requestId);
      })
      .add('POST', '/api/plans/:plan/intent', async (ctx) => {
        const actor = await ctx.actor();
        const plan = validate(planSchema, param(ctx, 'plan'));
        return json(200, await ctx.services.plans.registerIntent(actor, plan), ctx.requestId);
      })

      // Account (FR8.2)
      .add('DELETE', '/api/account', async (ctx) => {
        const actor = await ctx.actor();
        await ctx.body(deleteAccountSchema);
        await ctx.services.account.deleteAccount(actor);
        return noContent(ctx.requestId);
      })
  );
}
