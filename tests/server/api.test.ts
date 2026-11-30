import { describe, expect, it } from 'vitest';
import { t } from '../../shared/i18n/ro.ts';
import { createFixture } from './fixtures.ts';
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
