/**
 * Login (FR1.1). A wrong email or password shows one generic Romanian message that does
 * not say which of the two was wrong. Links to the privacy notice (FR8.1).
 */
import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { api, ApiError } from '../api.ts';
import { FieldError } from '../components/FieldError.tsx';
import { t } from '../i18n.ts';

export function LoginPage({ onLoggedIn }: { onLoggedIn(): void }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | undefined>();
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(undefined);
    try {
      await api.login(email.trim(), password);
      onLoggedIn();
    } catch (err) {
      const isCredentialProblem = err instanceof ApiError && (err.status === 401 || err.status === 400);
      setError(isCredentialProblem ? t('login.invalidCredentials') : err instanceof Error ? err.message : t('errors.generic'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="login">
      <h1>{t('app.name')}</h1>
      <form className="card form" onSubmit={submit} data-testid="login-form" noValidate>
        <h2>{t('login.title')}</h2>
        <label>
          {t('login.email')}
          <input type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} data-testid="login-email-input" />
        </label>
        <label>
          {t('login.password')}
          <input type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} data-testid="login-password-input" />
        </label>
        <FieldError message={error} testId="login-error" />
        <button type="submit" className="primary" disabled={busy} data-testid="login-submit-button">
          {t('login.submit')}
        </button>
      </form>
      <Link to="/privacy" data-testid="login-privacy-link">{t('login.privacyLink')}</Link>
    </main>
  );
}
