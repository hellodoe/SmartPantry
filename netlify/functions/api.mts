/**
 * Netlify function for the whole API. `netlify.toml` rewrites `/api/*` here; the app
 * normalizes the path. A configuration error is logged and answered with the generic
 * Romanian message (NFR10).
 */
import { getProductionContainer } from '../../server/container.ts';
import { consoleLogger } from '../../server/logger.ts';
import { t } from '../../shared/i18n/ro.ts';

export default async function handler(request: Request): Promise<Response> {
  try {
    return await getProductionContainer().app.handle(request);
  } catch (error) {
    consoleLogger.log('error', 'API function failed before handling the request', { error });
    return new Response(JSON.stringify({ error: t('errors.generic') }), {
      status: 500,
      headers: { 'content-type': 'application/json; charset=utf-8' },
    });
  }
}
