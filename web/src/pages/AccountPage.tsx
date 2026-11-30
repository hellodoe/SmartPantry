/**
 * Account deletion (FR8.2): the user types the confirmation word, then everything is
 * deleted and the session ends.
 */
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../api.ts';
import { FieldError } from '../components/FieldError.tsx';
import { t } from '../i18n.ts';

export function AccountPage() {
  const navigate = useNavigate();
  const [confirmation, setConfirmation] = useState('');
  const [error, setError] = useState<string | undefined>();
  const [busy, setBusy] = useState(false);
  const word = t('account.deleteWord');

  async function remove() {
    setBusy(true);
    try {
      await api.deleteAccount(confirmation);
      navigate('/login', { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : t('errors.generic'));
      setBusy(false);
    }
  }

  return (
    <section data-testid="account-page">
      <h1>{t('account.title')}</h1>
      <div className="card form">
        <h2>{t('account.deleteTitle')}</h2>
        <p>{t('account.deleteWarning')}</p>
        <label>
          {t('account.deleteTypePrompt', { word })}
          <input value={confirmation} onChange={(e) => setConfirmation(e.target.value)} autoComplete="off" data-testid="account-delete-confirm-input" />
        </label>
        <FieldError message={error} testId="account-delete-error" />
        <button type="button" className="danger" disabled={busy || confirmation !== word} onClick={() => void remove()} data-testid="account-delete-button">
          {t('account.deleteButton')}
        </button>
      </div>
    </section>
  );
}
