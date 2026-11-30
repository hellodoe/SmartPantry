/**
 * Privacy notice (FR8.1), reachable from the login screen and the app menu.
 */
import { Link } from 'react-router-dom';
import { api } from '../api.ts';
import { t } from '../i18n.ts';

export function PrivacyPage() {
  return (
    <section className="prose" data-testid="privacy-page">
      <h1>{t('privacy.title')}</h1>
      <h2>{t('privacy.storedTitle')}</h2>
      <p>{t('privacy.stored')}</p>
      <h2>{t('privacy.whyTitle')}</h2>
      <p>{t('privacy.why')}</p>
      <h2>{t('privacy.aiTitle')}</h2>
      <p>{t('privacy.ai')}</p>
      <h2>{t('privacy.photosTitle')}</h2>
      <p>{t('privacy.photos')}</p>
      <h2>{t('privacy.deleteTitle')}</h2>
      <p>{t('privacy.delete')}</p>
      {!api.isLoggedIn() && (
        <Link to="/login" data-testid="privacy-back-to-login-link">{t('privacy.backToLogin')}</Link>
      )}
    </section>
  );
}
