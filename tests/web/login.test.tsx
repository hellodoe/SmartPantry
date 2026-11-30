import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { api, ApiError } from '../../web/src/api.ts';
import { LoginPage } from '../../web/src/pages/LoginPage.tsx';
import { t } from '../../shared/i18n/ro.ts';
vi.mock('../../web/src/api.ts', async (importOriginal) => (await import('./api-mock.ts')).mockApiModule(importOriginal as never));

describe('LoginPage (FR1.1)', () => {
  it('shows the generic Romanian error for wrong credentials and stays on the page', async () => {
    vi.mocked(api.login).mockRejectedValue(new ApiError(401, 'server text'));
    const onLoggedIn = vi.fn();
    render(
      <MemoryRouter>
        <LoginPage onLoggedIn={onLoggedIn} />
      </MemoryRouter>,
    );

    await userEvent.type(screen.getByTestId('login-email-input'), 'ana@example.test');
    await userEvent.type(screen.getByTestId('login-password-input'), 'gresit');
    await userEvent.click(screen.getByTestId('login-submit-button'));

    expect(await screen.findByTestId('login-error')).toHaveTextContent(t('login.invalidCredentials'));
    expect(api.login).toHaveBeenCalledWith('ana@example.test', 'gresit');
    expect(onLoggedIn).not.toHaveBeenCalled();
    expect(screen.getByTestId('login-privacy-link')).toHaveAttribute('href', '/privacy');
  });
});
