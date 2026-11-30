import { describe, expect, it } from 'vitest';
import { RECEIPT_UPLOAD_MAX_BODY_BYTES, RECEIPT_UPLOAD_MAX_BYTES } from '../../shared/domain.ts';
import { t } from '../../shared/i18n/ro.ts';
import { createFixture, JPEG_BYTES } from './fixtures.ts';
import { buildApp } from './http-helpers.ts';

describe('API', () => {
  it('logs in with email and password, records first_login once, and gives one generic error otherwise (FR1.1)', async () => {
    const fixture = await createFixture();
    const api = buildApp(fixture);

    const ok = await api.call('POST', '/api/auth/login', { body: { email: fixture.a.email, password: fixture.a.password } });
    expect(ok.status).toBe(200);
    expect(ok.body).toEqual({ accessToken: expect.any(String), refreshToken: expect.any(String), expiresIn: expect.any(Number) });
    await api.call('POST', '/api/auth/login', { body: { email: fixture.a.email, password: fixture.a.password } });
    const logins = (await fixture.repos.events.listUntil('9999-12-31')).filter((event) => event.type === 'first_login');
    expect(logins).toHaveLength(1);

    const wrongPassword = await api.call('POST', '/api/auth/login', { body: { email: fixture.a.email, password: 'wrong' } });
    const unknownEmail = await api.call('POST', '/api/auth/login', { body: { email: 'nobody@example.test', password: 'wrong' } });
    expect(wrongPassword.status).toBe(401);
    expect(wrongPassword.body.error).toBe(t('login.invalidCredentials'));
    expect(unknownEmail.body.error).toBe(wrongPassword.body.error);
  });

  it('answers 401 without a valid bearer token', async () => {
    const api = buildApp(await createFixture());

    const missing = await api.call('GET', '/api/items');
    const invalid = await api.call('GET', '/api/items', { token: 'not-a-token' });

    expect(missing.status).toBe(401);
    expect(invalid.status).toBe(401);
    expect(missing.body.error).toBe(t('errors.unauthorized'));
  });

  it('answers 400 with Romanian field messages for invalid input (NFR5)', async () => {
    const fixture = await createFixture();
    const api = buildApp(fixture);

    const response = await api.call('POST', '/api/items', {
      token: fixture.a.token,
      body: { name: '', category: 'dairy', quantity: 0, unit: 'cup' },
    });

    expect(response.status).toBe(400);
    expect(response.body.fields).toEqual({
      name: t('validation.nameLength'),
      quantity: t('validation.quantityPositive'),
      unit: t('validation.unit'),
    });
  });

  it('rejects a receipt body over 5 MB, or a photo over 3.5 MB, with the FR3.1 message before storing anything (R-01)', async () => {
    const fixture = await createFixture();
    const api = buildApp(fixture);

    // A body over the body limit is refused before it is parsed.
    const hugeBody = 'A'.repeat(RECEIPT_UPLOAD_MAX_BODY_BYTES + 4);
    const response = await api.call('POST', '/api/receipts', { token: fixture.a.token, body: { mediaType: 'image/jpeg', data: hugeBody } });
    expect(response.status).toBe(400);
    expect(response.body.fields).toEqual({ data: t('receipt.badFormat') });

    // A body under the body limit whose decoded photo is over the photo limit
    // (it would fail at the AI's 5 MB base64 image limit) is refused too.
    const bigPhoto = Buffer.alloc(RECEIPT_UPLOAD_MAX_BYTES + 1024, 0xff).toString('base64');
    expect(bigPhoto.length).toBeLessThan(RECEIPT_UPLOAD_MAX_BODY_BYTES);
    const tooBig = await api.call('POST', '/api/receipts', { token: fixture.a.token, body: { mediaType: 'image/jpeg', data: bigPhoto } });
    expect(tooBig.status).toBe(400);
    expect(tooBig.body.fields).toEqual({ data: t('receipt.badFormat') });

    expect(fixture.storage.paths()).toEqual([]);
    expect(fixture.ai.receiptCalls).toHaveLength(0);

    // A photo within the limit still goes through the same path.
    const small = await api.call('POST', '/api/receipts', {
      token: fixture.a.token,
      body: { mediaType: 'image/jpeg', data: Buffer.from(JPEG_BYTES).toString('base64') },
    });
    expect(small.status).toBe(201);
    expect(fixture.storage.paths()).toHaveLength(1);
  });

  it('turns an unexpected error into a Romanian message with a request id and no stack trace (NFR10)', async () => {
    const fixture = await createFixture();
    const broken = {
      ...fixture.services,
      inventory: {
        ...fixture.services.inventory,
        list: async () => {
          throw new Error('database exploded at SecretModule.query');
        },
      },
    };
    const api = buildApp(fixture, broken);

    const response = await api.call('GET', '/api/items', { token: fixture.a.token });

    expect(response.status).toBe(500);
    expect(response.body).toEqual({ error: t('errors.generic'), requestId: expect.any(String) });
    expect(response.headers.get('x-request-id')).toBe(response.body.requestId);
    expect(JSON.stringify(response.body)).not.toContain('SecretModule');
    expect(api.reportError).toHaveBeenCalledWith(expect.any(Error), response.body.requestId);
  });
});
